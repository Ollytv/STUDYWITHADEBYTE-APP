// firebase-functions/src/qrReps.ts
//
// Course-rep access for QR attendance. A student can ASK to become a course rep
// (qrReps/{uid} with status "pending"); only an admin can approve. Approval is
// checked server-side by requireApprovedRep() in qrCommon.ts on every rep call.
//
//   status: pending → approved | rejected      approved → revoked
import { getAuth } from 'firebase-admin/auth';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db, FieldValue, Timestamp, requireAdmin } from './admin';
import { QR_OPTIONS, requireSignedIn } from './qrCommon';

type RepStatus = 'pending' | 'approved' | 'rejected' | 'revoked';

// ───────────────────────── Student: ask for access ─────────────────────────
export const qrRequestRepAccess = onCall(QR_OPTIONS, async (request) => {
  const uid = requireSignedIn(request);
  const note = typeof request.data?.note === 'string' ? request.data.note.trim().slice(0, 300) : '';

  const ref = db.collection('qrReps').doc(uid);
  const existing = await ref.get();
  if (existing.exists) {
    const status = existing.get('status') as RepStatus;
    if (status === 'approved') return { status };
    if (status === 'pending') return { status };
    throw new HttpsError('failed-precondition', 'Your request was not approved. Please contact support if you think this is a mistake.');
  }

  const [profile, authUser] = await Promise.all([
    db.doc(`users/${uid}/meta/profile`).get(),
    getAuth().getUser(uid),
  ]);
  await ref.set({
    status: 'pending',
    name: String(profile.get('fullName') ?? authUser.displayName ?? 'Student').slice(0, 80),
    email: authUser.email ?? null,
    department: String(profile.get('department') ?? '').slice(0, 80),
    note,
    requestedAt: FieldValue.serverTimestamp(),
  });
  return { status: 'pending' as const };
});

// ───────────────────────── Admin ─────────────────────────
interface RepRow {
  uid: string;
  name: string;
  email: string | null;
  department: string;
  note: string;
  status: RepStatus;
  requestedAt: number | null;
  decidedAt: number | null;
}

function toRow(id: string, data: FirebaseFirestore.DocumentData): RepRow {
  const ms = (v: unknown) => (v instanceof Timestamp ? v.toMillis() : null);
  return {
    uid: id,
    name: String(data.name ?? 'Student'),
    email: (data.email as string | null) ?? null,
    department: String(data.department ?? ''),
    note: String(data.note ?? ''),
    status: data.status as RepStatus,
    requestedAt: ms(data.requestedAt),
    decidedAt: ms(data.decidedAt),
  };
}

export const adminListQrReps = onCall(QR_OPTIONS, async (request) => {
  await requireAdmin(request);
  const [pending, approved] = await Promise.all([
    db.collection('qrReps').where('status', '==', 'pending').limit(100).get(),
    db.collection('qrReps').where('status', '==', 'approved').limit(100).get(),
  ]);
  const byRequested = (a: RepRow, b: RepRow) => (b.requestedAt ?? 0) - (a.requestedAt ?? 0);
  return {
    pending: pending.docs.map((d) => toRow(d.id, d.data())).sort(byRequested),
    approved: approved.docs.map((d) => toRow(d.id, d.data())).sort(byRequested),
  };
});

/** Approve / reject / revoke. Approving works with or without a prior request. */
export const adminSetQrRep = onCall(QR_OPTIONS, async (request) => {
  const adminUid = await requireAdmin(request);
  const status = request.data?.status as RepStatus;
  if (!['approved', 'rejected', 'revoked'].includes(status)) {
    throw new HttpsError('invalid-argument', 'status must be approved, rejected or revoked.');
  }

  // Target: a uid, or an email / @username to look up.
  const rawUid = typeof request.data?.uid === 'string' ? request.data.uid.trim() : '';
  const rawQuery = typeof request.data?.query === 'string' ? request.data.query.trim() : '';
  const auth = getAuth();
  let target;
  try {
    if (rawUid) {
      if (rawUid.length < 10 || rawUid.length > 128 || /[\s/]/.test(rawUid)) throw new HttpsError('invalid-argument', 'Invalid user id.');
      target = await auth.getUser(rawUid);
    } else if (rawQuery.includes('@') && rawQuery.indexOf('@') > 0) {
      target = await auth.getUserByEmail(rawQuery.toLowerCase());
    } else if (rawQuery) {
      const username = rawQuery.toLowerCase().replace(/^@/, '');
      const match = await db.collection('publicProfiles').where('username', '==', username).limit(1).get();
      if (match.empty) throw new HttpsError('not-found', 'No student found for that search.');
      target = await auth.getUser(match.docs[0].id);
    } else {
      throw new HttpsError('invalid-argument', 'Enter an email, @username or user id.');
    }
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    throw new HttpsError('not-found', 'No student found for that search.');
  }

  const ref = db.collection('qrReps').doc(target.uid);
  const snap = await ref.get();
  if (!snap.exists && status !== 'approved') {
    throw new HttpsError('failed-precondition', 'That student has no course rep request.');
  }

  if (!snap.exists) {
    const profile = await db.doc(`users/${target.uid}/meta/profile`).get();
    await ref.set({
      status,
      name: String(profile.get('fullName') ?? target.displayName ?? 'Student').slice(0, 80),
      email: target.email ?? null,
      department: String(profile.get('department') ?? '').slice(0, 80),
      note: '',
      requestedAt: FieldValue.serverTimestamp(),
      decidedAt: FieldValue.serverTimestamp(),
      decidedBy: adminUid,
    });
  } else {
    await ref.update({ status, decidedAt: FieldValue.serverTimestamp(), decidedBy: adminUid });
  }

  await db.collection('adminAuditLog').add({
    adminUid,
    action: `qr_rep_${status}`,
    targetUid: target.uid,
    details: {},
    createdAt: FieldValue.serverTimestamp(),
  });
  return { uid: target.uid, email: target.email ?? null, status };
});
