// firebase-functions/src/qrAttendance.ts
//
// QR class attendance. Every decision that matters (is the code genuine, is it
// today's, is the session open, has this student / device already checked in)
// is made here with the Admin SDK. The client only displays results; firestore
// rules deny all client writes to these collections.
//
// Collections
//   qrReps/{uid}                                   approval doc (see qrReps.ts)
//   qrCourses/{courseId}                           course owned by an approved rep
//   qrSecrets/{courseId}                           HMAC secret — server only, no client rules
//   qrCourses/{c}/sessions/{YYYY-MM-DD}            today's nonce, window, closed flag
//   qrCourses/{c}/sessions/{date}/records/{uid}    one check-in per student (uid = doc id)
//   qrCourses/{c}/sessions/{date}/devices/{hash}   which uid used which device today
//   qrCourses/{c}/sessions/{date}/blocked/{auto}   blocked multi-account attempts
import { getAuth } from 'firebase-admin/auth';
import * as logger from 'firebase-functions/logger';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { db, FieldValue, Timestamp } from './admin';
import {
  QR_OPTIONS, TIME_RE, ClassLite,
  deviceHash, failure, lagosDate, lagosDayEnd, makeToken, newNonce, newSecret, parseToken,
  pickClass, receiptId, requireApprovedRep, requireCourseId, requireSignedIn, requireString,
  scanWindow, verifySig,
} from './qrCommon';

const MAX_COURSES_PER_REP = 20;

type TrackerSync = 'synced' | 'already_attended' | 'no_matching_class' | 'failed' | 'pending';

// ───────────────────────── Shared helpers ─────────────────────────
interface CourseDoc {
  repUid: string;
  courseCode: string;
  courseName: string;
  startTime: string;
  endTime: string;
}

async function loadOwnedCourse(courseId: string, repUid: string) {
  const ref = db.collection('qrCourses').doc(courseId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Course not found.');
  const course = snap.data() as CourseDoc;
  if (course.repUid !== repUid) throw new HttpsError('permission-denied', 'This is not your course.');
  return { ref, course };
}

/** Get today's session doc, creating it (fresh nonce, default window) on first use. */
async function ensureSession(courseRef: FirebaseFirestore.DocumentReference, course: CourseDoc, date: string) {
  const sessionRef = courseRef.collection('sessions').doc(date);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(sessionRef);
    if (snap.exists) return { sessionRef, session: snap.data()! };
    const w = scanWindow(date, course.startTime, course.endTime);
    const session = {
      date,
      nonce: newNonce(),
      closed: false,
      startTime: course.startTime,
      endTime: course.endTime,
      opensAt: w.opensAt,
      closesAt: w.closesAt,
      blockedCount: 0,
      createdAt: FieldValue.serverTimestamp(),
    };
    tx.set(sessionRef, session);
    return { sessionRef, session: session as Record<string, unknown> };
  });
}

async function getSecret(courseId: string): Promise<string> {
  const snap = await db.collection('qrSecrets').doc(courseId).get();
  const secret = snap.get('secret');
  if (typeof secret !== 'string') throw new HttpsError('internal', 'Course is missing its signing key.');
  return secret;
}

async function codePayload(courseId: string, courseRef: FirebaseFirestore.DocumentReference, course: CourseDoc) {
  const date = lagosDate();
  const { session } = await ensureSession(courseRef, course, date);
  const secret = await getSecret(courseId);
  return {
    token: makeToken(secret, courseId, date, String(session.nonce)),
    date,
    expiresAt: lagosDayEnd(),
    course: { id: courseId, courseCode: course.courseCode, courseName: course.courseName },
    session: {
      closed: !!session.closed,
      startTime: String(session.startTime),
      endTime: String(session.endTime),
      opensAt: Number(session.opensAt),
      closesAt: Number(session.closesAt),
    },
  };
}

async function studentIdentity(uid: string, fallbackName?: string) {
  const [profile, publicProfile] = await Promise.all([
    db.doc(`users/${uid}/meta/profile`).get(),
    db.doc(`publicProfiles/${uid}`).get(),
  ]);
  const name =
    (profile.get('fullName') as string | undefined) ||
    (publicProfile.get('displayName') as string | undefined) ||
    fallbackName ||
    'Student';
  return {
    name: String(name).slice(0, 80),
    matric: String((profile.get('matricNumber') as string | undefined) ?? '').slice(0, 40),
    semester: profile.get('currentSemester') as string | undefined,
    academicYear: profile.get('currentAcademicYear') as string | undefined,
  };
}

/**
 * One-way sync: QR → the student's manual tracker. Never reads the tracker back
 * into QR records. If the student already tapped "Missed" for that class that
 * day, QR overrides it (QR is stronger evidence); if they already tapped
 * "Attended", nothing is double counted.
 */
async function syncTracker(
  uid: string,
  courseCode: string,
  date: string,
  receipt: string,
  semester?: string,
  academicYear?: string,
): Promise<{ status: TrackerSync; classId?: string }> {
  try {
    const classesSnap = await db.collection(`users/${uid}/classes`).get();
    const classes: ClassLite[] = classesSnap.docs.map((d) => ({
      id: d.id,
      courseCode: String(d.get('courseCode') ?? ''),
      day: d.get('day'),
      semester: d.get('semester'),
      academicYear: d.get('academicYear'),
    }));
    const cls = pickClass(classes, courseCode, date, semester, academicYear);
    if (!cls) return { status: 'no_matching_class' };

    const attCol = db.collection(`users/${uid}/attendance`);
    const existing = await attCol.where('classId', '==', cls.id).get();
    // The manual page stamps records with the UTC date, QR uses the Lagos date.
    const dates = new Set([date, new Date().toISOString().slice(0, 10)]);
    const sameDay = existing.docs.filter((d) => dates.has(String(d.get('date'))));

    if (sameDay.some((d) => d.get('attended') === true)) {
      return { status: 'already_attended', classId: cls.id };
    }

    const missed = sameDay.find((d) => d.get('attended') === false);
    if (missed) {
      await missed.ref.update({ attended: true, note: 'QR verified', source: 'qr_verified', receiptId: receipt });
    } else {
      const id = `qr_${cls.id}_${date}`;
      await attCol.doc(id).set({
        id, classId: cls.id, date, attended: true, note: 'QR verified', source: 'qr_verified', receiptId: receipt,
      });
    }

    // Recompute the class totals exactly as the app's updateClassAttendanceStats does.
    const all = await attCol.where('classId', '==', cls.id).get();
    const total = all.size;
    const attended = all.docs.filter((d) => d.get('attended') === true).length;
    await db.doc(`users/${uid}/classes/${cls.id}`).update({
      totalClassesHeld: total,
      totalClassesAttended: attended,
      attendancePercentage: total > 0 ? Math.round((attended / total) * 100) : 0,
      updatedAt: new Date().toISOString(),
    });
    return { status: 'synced', classId: cls.id };
  } catch (error) {
    logger.error('qr tracker sync failed', { uid, error: String(error) });
    return { status: 'failed' };
  }
}

// ───────────────────────── Rep: create a course ─────────────────────────
export const qrCreateCourse = onCall(QR_OPTIONS, async (request) => {
  const repUid = await requireApprovedRep(request);
  const courseCode = requireString(request.data?.courseCode, 'Course code', 20).toUpperCase().replace(/\s+/g, ' ');
  const courseName = requireString(request.data?.courseName, 'Course name', 80);
  const startTime = String(request.data?.startTime ?? '');
  const endTime = String(request.data?.endTime ?? '');
  if (!TIME_RE.test(startTime) || !TIME_RE.test(endTime) || endTime <= startTime) {
    throw new HttpsError('invalid-argument', 'Enter a valid class start and end time (end after start).');
  }

  const existing = await db.collection('qrCourses').where('repUid', '==', repUid).count().get();
  if (existing.data().count >= MAX_COURSES_PER_REP) {
    throw new HttpsError('resource-exhausted', `You can manage up to ${MAX_COURSES_PER_REP} courses.`);
  }

  const repDoc = await db.collection('qrReps').doc(repUid).get();
  const ref = db.collection('qrCourses').doc();
  const batch = db.batch();
  batch.set(ref, {
    repUid,
    repName: String(repDoc.get('name') ?? 'Course rep'),
    courseCode,
    courseName,
    startTime,
    endTime,
    createdAt: FieldValue.serverTimestamp(),
  });
  batch.set(db.collection('qrSecrets').doc(ref.id), { secret: newSecret(), createdAt: FieldValue.serverTimestamp() });
  await batch.commit();
  return { courseId: ref.id };
});

// ───────────────────────── Rep: today's code ─────────────────────────
export const qrGetDailyCode = onCall(QR_OPTIONS, async (request) => {
  const repUid = await requireApprovedRep(request);
  const courseId = requireCourseId(request.data?.courseId);
  const { ref, course } = await loadOwnedCourse(courseId, repUid);
  return codePayload(courseId, ref, course);
});

export const qrManageSession = onCall(QR_OPTIONS, async (request) => {
  const repUid = await requireApprovedRep(request);
  const courseId = requireCourseId(request.data?.courseId);
  const action = request.data?.action;
  const { ref, course } = await loadOwnedCourse(courseId, repUid);
  const date = lagosDate();
  const { sessionRef } = await ensureSession(ref, course, date);

  if (action === 'close') {
    await sessionRef.update({ closed: true });
  } else if (action === 'reopen') {
    await sessionRef.update({ closed: false });
  } else if (action === 'regenerate') {
    // Old printouts / forwarded photos stop working immediately; students who
    // already checked in keep their record.
    await sessionRef.update({ nonce: newNonce() });
  } else if (action === 'setWindow') {
    const startTime = String(request.data?.startTime ?? '');
    const endTime = String(request.data?.endTime ?? '');
    if (!TIME_RE.test(startTime) || !TIME_RE.test(endTime) || endTime <= startTime) {
      throw new HttpsError('invalid-argument', 'Enter a valid start and end time (end after start).');
    }
    const w = scanWindow(date, startTime, endTime);
    await sessionRef.update({ startTime, endTime, opensAt: w.opensAt, closesAt: w.closesAt });
    if (request.data?.saveAsDefault === true) {
      await ref.update({ startTime, endTime });
      course.startTime = startTime;
      course.endTime = endTime;
    }
  } else {
    throw new HttpsError('invalid-argument', 'Unknown action.');
  }
  return codePayload(courseId, ref, course);
});

// ───────────────────────── Student: submit a scan ─────────────────────────
interface ScanRequest { token: string; deviceId: string }

export const qrSubmitScan = onCall<ScanRequest>(QR_OPTIONS, async (request) => {
  const uid = requireSignedIn(request);
  const parsed = parseToken(request.data?.token);
  if (!parsed) throw failure('failed-precondition', 'That is not a StudiByte class QR code.', 'invalid');
  const deviceId = request.data?.deviceId;
  if (typeof deviceId !== 'string' || deviceId.length < 16 || deviceId.length > 100) {
    throw new HttpsError('invalid-argument', 'This device could not be identified. Reload the app and try again.');
  }

  const { courseId, date } = parsed;
  const today = lagosDate();
  if (date < today) {
    throw failure('failed-precondition', "This QR code has expired. Ask your course rep for today's code.", 'expired');
  }
  if (date > today) throw failure('failed-precondition', 'That is not a valid code for today.', 'invalid');

  const courseRef = db.collection('qrCourses').doc(courseId);
  const sessionRef = courseRef.collection('sessions').doc(date);
  const recordRef = sessionRef.collection('records').doc(uid);

  const [courseSnap, secretSnap, identity] = await Promise.all([
    courseRef.get(),
    db.collection('qrSecrets').doc(courseId).get(),
    studentIdentity(uid, request.auth?.token?.name as string | undefined),
  ]);
  if (!courseSnap.exists || !secretSnap.exists) throw failure('failed-precondition', 'That QR code is not valid.', 'invalid');
  const course = courseSnap.data() as CourseDoc;
  const secret = String(secretSnap.get('secret'));
  const hash = deviceHash(secret, deviceId);
  const devRef = sessionRef.collection('devices').doc(hash);
  const receipt = receiptId(secret, courseId, date, uid);
  const now = Timestamp.now();

  try {
    await db.runTransaction(async (tx) => {
      const [sessionSnap, recordSnap, devSnap] = await Promise.all([tx.get(sessionRef), tx.get(recordRef), tx.get(devRef)]);
      if (!sessionSnap.exists) throw failure('failed-precondition', 'That QR code is not valid.', 'invalid');
      const session = sessionSnap.data()!;
      if (!verifySig(secret, parsed, String(session.nonce))) {
        // Either forged, or the rep regenerated the code after this one was printed/shared.
        throw failure('failed-precondition', "This QR code is no longer valid. Ask your course rep for today's code.", 'invalid');
      }

      if (recordSnap.exists) {
        throw failure('already-exists', 'You are already checked in for this class today.', 'duplicate', {
          receipt: receiptView(recordSnap.data()!, course),
        });
      }
      if (session.closed) {
        throw failure('failed-precondition', 'Check-in for this class has been closed by the course rep.', 'closed');
      }
      const ms = now.toMillis();
      if (ms < Number(session.opensAt)) {
        throw failure('failed-precondition', `Check-in opens at ${shiftMinutes(String(session.startTime), -15)} for this class.`, 'too_early');
      }
      if (ms > Number(session.closesAt)) {
        throw failure('failed-precondition', 'The check-in window for this class has ended.', 'outside_window');
      }
      if (devSnap.exists && devSnap.get('uid') !== uid) {
        throw failure('permission-denied', 'This device has already been used to check in another account for this class.', 'device_in_use');
      }

      tx.set(recordRef, {
        uid,
        name: identity.name,
        matric: identity.matric,
        method: 'qr_verified',
        receiptId: receipt,
        courseCode: course.courseCode,
        courseName: course.courseName,
        date,
        checkedInAt: now,
        deviceHash: hash,
        trackerSync: 'pending',
      });
      tx.set(devRef, { uid, at: now });
    });
  } catch (error) {
    if (error instanceof HttpsError && (error.details as { reason?: string } | undefined)?.reason === 'device_in_use') {
      // Leave a trace so the rep can see blocked attempts. Written outside the
      // (rolled-back) transaction.
      await Promise.all([
        sessionRef.collection('blocked').add({ uid, name: identity.name, reason: 'device_in_use', at: now }),
        sessionRef.update({ blockedCount: FieldValue.increment(1) }),
      ]).catch((e) => logger.warn('could not log blocked scan', { error: String(e) }));
    }
    throw error;
  }

  const sync = await syncTracker(uid, course.courseCode, date, receipt, identity.semester, identity.academicYear);
  await recordRef.update({ trackerSync: sync.status, ...(sync.classId ? { trackerClassId: sync.classId } : {}) })
    .catch((e) => logger.warn('could not store tracker sync status', { error: String(e) }));

  return {
    receipt: {
      receiptId: receipt,
      courseCode: course.courseCode,
      courseName: course.courseName,
      date,
      checkedInAt: now.toMillis(),
      method: 'qr_verified' as const,
      studentName: identity.name,
      trackerSync: sync.status,
    },
  };
});

function receiptView(data: FirebaseFirestore.DocumentData, course: CourseDoc) {
  const at = data.checkedInAt as Timestamp | undefined;
  return {
    receiptId: String(data.receiptId ?? ''),
    courseCode: course.courseCode,
    courseName: course.courseName,
    date: String(data.date ?? ''),
    checkedInAt: at ? at.toMillis() : Date.now(),
    method: String(data.method ?? 'qr_verified'),
    studentName: String(data.name ?? ''),
    trackerSync: String(data.trackerSync ?? 'pending'),
  };
}

function shiftMinutes(hhmm: string, delta: number): string {
  const [h, m] = hhmm.split(':').map(Number);
  const total = Math.max(0, h * 60 + m + delta);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

// ───────────────────────── Rep: manual check-in ─────────────────────────
// Bypasses the window / device checks (the rep is vouching in person) but never
// the duplicate check. Logged as `manual_rep`, distinct from `qr_verified`.
export const qrRepCheckIn = onCall(QR_OPTIONS, async (request) => {
  const repUid = await requireApprovedRep(request);
  const courseId = requireCourseId(request.data?.courseId);
  const raw = requireString(request.data?.student, 'Student', 200);
  const { ref, course } = await loadOwnedCourse(courseId, repUid);

  // Look the student up by email or @username (same as the admin student finder).
  const auth = getAuth();
  let target;
  try {
    if (raw.includes('@') && raw.indexOf('@') > 0) {
      target = await auth.getUserByEmail(raw.toLowerCase());
    } else {
      const username = raw.toLowerCase().replace(/^@/, '');
      const match = await db.collection('publicProfiles').where('username', '==', username).limit(1).get();
      if (match.empty) throw new HttpsError('not-found', 'No student found. Try their email or @username.');
      target = await auth.getUser(match.docs[0].id);
    }
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    throw new HttpsError('not-found', 'No student found. Try their email or @username.');
  }

  const date = lagosDate();
  const { sessionRef } = await ensureSession(ref, course, date);
  const secret = await getSecret(courseId);
  const identity = await studentIdentity(target.uid, target.displayName ?? undefined);
  const recordRef = sessionRef.collection('records').doc(target.uid);
  const receipt = receiptId(secret, courseId, date, target.uid);

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(recordRef);
    if (snap.exists) throw failure('already-exists', `${identity.name} is already checked in.`, 'duplicate');
    tx.set(recordRef, {
      uid: target.uid,
      name: identity.name,
      matric: identity.matric,
      method: 'manual_rep',
      checkedInBy: repUid,
      receiptId: receipt,
      courseCode: course.courseCode,
      courseName: course.courseName,
      date,
      checkedInAt: Timestamp.now(),
      trackerSync: 'pending',
    });
  });

  const sync = await syncTracker(target.uid, course.courseCode, date, receipt, identity.semester, identity.academicYear);
  await recordRef.update({ trackerSync: sync.status, ...(sync.classId ? { trackerClassId: sync.classId } : {}) })
    .catch((e) => logger.warn('could not store tracker sync status', { error: String(e) }));

  return { uid: target.uid, name: identity.name, trackerSync: sync.status };
});
