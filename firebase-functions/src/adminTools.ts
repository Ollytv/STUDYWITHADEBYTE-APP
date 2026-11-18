// firebase-functions/src/adminTools.ts
//
// Admin-panel callables. EVERY one re-checks admins/{uid} on the server via
// requireAdmin() — the admin page is only a UI. All writes also leave an
// entry in adminAuditLog (server-write only).
import { getAuth } from 'firebase-admin/auth';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db, FieldValue, Timestamp, requireAdmin } from './admin';
import { getBillingConfig, invalidateBillingCache } from './entitlement';
import { MESSAGING_CALLABLE_OPTIONS } from './messagingConfig';

const OPTIONS = { ...MESSAGING_CALLABLE_OPTIONS, maxInstances: 5 };
const DAY_MS = 86_400_000;
const LAGOS_OFFSET_MS = 3_600_000; // Africa/Lagos is UTC+1, no DST
const MAX_GRANT_DAYS = 365;

function lagosDay(ms: number): string {
  return new Date(ms + LAGOS_OFFSET_MS).toISOString().slice(0, 10);
}
function lagosDayStart(ms: number): number {
  return Math.floor((ms + LAGOS_OFFSET_MS) / DAY_MS) * DAY_MS - LAGOS_OFFSET_MS;
}

function requireUid(value: unknown): string {
  if (typeof value !== 'string' || value.length < 10 || value.length > 128 || /[\s/]/.test(value)) {
    throw new HttpsError('invalid-argument', 'A valid user id is required.');
  }
  return value;
}

async function audit(adminUid: string, action: string, targetUid: string | null, details: Record<string, unknown> = {}) {
  await db.collection('adminAuditLog').add({
    adminUid,
    action,
    targetUid,
    details,
    createdAt: FieldValue.serverTimestamp(),
  });
}

async function refuseIfAdmin(targetUid: string) {
  const isAdminTarget = (await db.collection('admins').doc(targetUid).get()).exists;
  if (isAdminTarget) throw new HttpsError('failed-precondition', 'This action is not allowed on admin accounts.');
}

// ───────────────────────── Overview: stats + revenue + switches ─────────────────────────
export const adminGetOverview = onCall(OPTIONS, async (request) => {
  await requireAdmin(request);
  const now = Date.now();

  const [billing, usersCount, activeSnap, paidSnap] = await Promise.all([
    getBillingConfig(),
    db.collection('users').count().get(),
    db.collection('entitlements').where('premiumUntil', '>', Timestamp.now()).select('premiumUntil', 'source').limit(5000).get(),
    // Single-field range query, so no composite index is needed. Only paid orders have paidAt.
    db.collection('orders').where('paidAt', '>', Timestamp.fromMillis(0)).orderBy('paidAt', 'desc').limit(5000).get(),
  ]);

  // Premium users
  let activeTrials = 0, activePaid = 0, activeGranted = 0;
  const expiringSoon: { uid: string; premiumUntil: number; source: string }[] = [];
  activeSnap.forEach((doc) => {
    const until = (doc.get('premiumUntil') as Timestamp).toMillis();
    const source = String(doc.get('source') ?? 'unknown');
    if (source === 'trial') activeTrials++;
    else if (source === 'admin') activeGranted++;
    else activePaid++;
    if (until - now <= 3 * DAY_MS) expiringSoon.push({ uid: doc.id, premiumUntil: until, source });
  });
  expiringSoon.sort((a, b) => a.premiumUntil - b.premiumUntil);

  // Revenue (naira), from orders the webhook marked paid
  const todayStart = lagosDayStart(now);
  let today = 0, last7 = 0, last30 = 0, allTime = 0;
  const daily = new Map<string, { amount: number; count: number }>();
  for (let i = 29; i >= 0; i--) daily.set(lagosDay(now - i * DAY_MS), { amount: 0, count: 0 });
  const recent: { orderId: string; uid: string; amount: number; paidAt: number }[] = [];

  paidSnap.forEach((doc) => {
    const amount = Number(doc.get('amount') ?? 0);
    const paidAt = (doc.get('paidAt') as Timestamp).toMillis();
    allTime += amount;
    if (paidAt >= todayStart) today += amount;
    if (paidAt >= todayStart - 6 * DAY_MS) last7 += amount;
    if (paidAt >= todayStart - 29 * DAY_MS) last30 += amount;
    const bucket = daily.get(lagosDay(paidAt));
    if (bucket) { bucket.amount += amount; bucket.count += 1; }
    if (recent.length < 20) recent.push({ orderId: doc.id, uid: String(doc.get('uid') ?? ''), amount, paidAt });
  });

  return {
    billing,
    stats: {
      totalUsers: usersCount.data().count,
      activePremium: activeSnap.size,
      activeTrials,
      activePaid,
      activeGranted,
      paidOrders: paidSnap.size,
    },
    revenue: {
      currency: 'NGN',
      today, last7, last30, allTime,
      daily: [...daily.entries()].map(([date, v]) => ({ date, ...v })),
      recent,
    },
    expiringSoon: expiringSoon.slice(0, 25),
  };
});

// ───────────────────────── Switches ─────────────────────────
export const adminSetBilling = onCall(OPTIONS, async (request) => {
  const adminUid = await requireAdmin(request);
  const { paymentsEnabled, premiumEnforced } = (request.data ?? {}) as Record<string, unknown>;
  const update: Record<string, unknown> = {};
  if (paymentsEnabled !== undefined) {
    if (typeof paymentsEnabled !== 'boolean') throw new HttpsError('invalid-argument', 'paymentsEnabled must be true or false.');
    update.paymentsEnabled = paymentsEnabled;
  }
  if (premiumEnforced !== undefined) {
    if (typeof premiumEnforced !== 'boolean') throw new HttpsError('invalid-argument', 'premiumEnforced must be true or false.');
    update.premiumEnforced = premiumEnforced;
  }
  if (Object.keys(update).length === 0) throw new HttpsError('invalid-argument', 'Nothing to change.');

  await db.doc('config/billing').set({ ...update, updatedAt: FieldValue.serverTimestamp(), updatedBy: adminUid }, { merge: true });
  invalidateBillingCache();
  await audit(adminUid, 'set_billing', null, update);
  return { billing: await getBillingConfig() };
});

// ───────────────────────── Student lookup ─────────────────────────
export const adminFindUser = onCall(OPTIONS, async (request) => {
  const adminUid = await requireAdmin(request);
  const raw = typeof request.data?.query === 'string' ? request.data.query.trim() : '';
  if (!raw || raw.length > 200) throw new HttpsError('invalid-argument', 'Enter an email, username or user id.');

  const auth = getAuth();
  let authUser;
  try {
    if (raw.includes('@') && raw.indexOf('@') > 0) {
      authUser = await auth.getUserByEmail(raw.toLowerCase());
    } else if (raw.length >= 20 && !/\s/.test(raw)) {
      authUser = await auth.getUser(raw);
    } else {
      const username = raw.toLowerCase().replace(/^@/, '');
      const match = await db.collection('publicProfiles').where('username', '==', username).limit(1).get();
      if (match.empty) throw new HttpsError('not-found', 'No student found for that search.');
      authUser = await auth.getUser(match.docs[0].id);
    }
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    throw new HttpsError('not-found', 'No student found for that search.');
  }

  const [entitlement, profile] = await Promise.all([
    db.doc(`entitlements/${authUser.uid}`).get(),
    db.doc(`publicProfiles/${authUser.uid}`).get(),
  ]);
  const until = entitlement.get('premiumUntil') as Timestamp | undefined;

  await audit(adminUid, 'find_user', authUser.uid, {});
  return {
    uid: authUser.uid,
    email: authUser.email ?? null,
    emailVerified: authUser.emailVerified,
    disabled: authUser.disabled,
    createdAt: authUser.metadata.creationTime ?? null,
    lastSignInAt: authUser.metadata.lastSignInTime ?? null,
    username: (profile.get('username') as string | undefined) ?? null,
    entitlement: {
      active: !!until && until.toMillis() > Date.now(),
      premiumUntil: until ? until.toMillis() : null,
      trialUsed: entitlement.get('trialUsed') === true,
      source: (entitlement.get('source') as string | undefined) ?? null,
    },
  };
});

// ───────────────────────── Grant / revoke premium ─────────────────────────
export const adminGrantPremium = onCall(OPTIONS, async (request) => {
  const adminUid = await requireAdmin(request);
  const uid = requireUid(request.data?.uid);
  const days = Number(request.data?.days);
  if (!Number.isInteger(days) || days < 1 || days > MAX_GRANT_DAYS) {
    throw new HttpsError('invalid-argument', `Days must be a whole number from 1 to ${MAX_GRANT_DAYS}.`);
  }
  try { await getAuth().getUser(uid); } catch { throw new HttpsError('not-found', 'That student does not exist.'); }

  const ref = db.doc(`entitlements/${uid}`);
  const premiumUntil = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const current = snap.get('premiumUntil') as Timestamp | undefined;
    const base = current ? Math.max(Date.now(), current.toMillis()) : Date.now();
    const until = Timestamp.fromMillis(base + days * DAY_MS);
    tx.set(ref, { premiumUntil: until, source: 'admin', grantedBy: adminUid, updatedAt: Timestamp.now() }, { merge: true });
    return until;
  });
  await audit(adminUid, 'grant_premium', uid, { days });
  return { premiumUntil: premiumUntil.toMillis() };
});

export const adminRevokePremium = onCall(OPTIONS, async (request) => {
  const adminUid = await requireAdmin(request);
  const uid = requireUid(request.data?.uid);
  await db.doc(`entitlements/${uid}`).set(
    { premiumUntil: Timestamp.now(), source: 'admin-revoked', updatedAt: Timestamp.now() },
    { merge: true },
  );
  await audit(adminUid, 'revoke_premium', uid, {});
  return { success: true };
});

// ───────────────────────── Email verification and account status ─────────────────────────
export const adminVerifyEmail = onCall(OPTIONS, async (request) => {
  const adminUid = await requireAdmin(request);
  const uid = requireUid(request.data?.uid);
  try {
    await getAuth().updateUser(uid, { emailVerified: true });
  } catch {
    throw new HttpsError('not-found', 'That student does not exist.');
  }
  await audit(adminUid, 'verify_email', uid, {});
  return { success: true };
});

export const adminSetUserDisabled = onCall(OPTIONS, async (request) => {
  const adminUid = await requireAdmin(request);
  const uid = requireUid(request.data?.uid);
  const disabled = request.data?.disabled;
  if (typeof disabled !== 'boolean') throw new HttpsError('invalid-argument', 'disabled must be true or false.');
  if (uid === adminUid) throw new HttpsError('failed-precondition', 'You cannot disable your own account.');
  await refuseIfAdmin(uid);
  try {
    await getAuth().updateUser(uid, { disabled });
    if (disabled) await getAuth().revokeRefreshTokens(uid);
  } catch {
    throw new HttpsError('not-found', 'That student does not exist.');
  }
  await audit(adminUid, disabled ? 'disable_user' : 'enable_user', uid, {});
  return { success: true };
});
