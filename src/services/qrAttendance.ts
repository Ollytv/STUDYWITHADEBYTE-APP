// src/services/qrAttendance.ts
//
// Client side of QR class attendance. Every write goes through a Cloud Function
// (firebase-functions/src/qrAttendance.ts) — firestore.rules deny client writes
// to the QR collections. This file only calls those functions and subscribes to
// the data the rules let a rep / student read.
import {
  collection, doc, onSnapshot, orderBy, query, where, Unsubscribe,
} from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import app, { auth, db } from './firebase';

// Must match QR_REGION in firebase-functions/src/qrCommon.ts.
const QR_REGION = 'europe-west2';
const fns = getFunctions(app, QR_REGION);

// ── Types ─────────────────────────────────────────────────────────────────────
export type RepStatus = 'pending' | 'approved' | 'rejected' | 'revoked';
export type TrackerSync = 'synced' | 'already_attended' | 'no_matching_class' | 'failed' | 'pending';

export interface QrCourse {
  id: string;
  courseCode: string;
  courseName: string;
  startTime: string;
  endTime: string;
}

export interface QrSessionInfo {
  closed: boolean;
  startTime: string;
  endTime: string;
  opensAt: number;
  closesAt: number;
}

export interface DailyCode {
  token: string;
  date: string;
  expiresAt: number;
  course: Pick<QrCourse, 'id' | 'courseCode' | 'courseName'>;
  session: QrSessionInfo;
}

export interface QrReceipt {
  receiptId: string;
  courseCode: string;
  courseName: string;
  date: string;
  checkedInAt: number;
  method: 'qr_verified' | 'manual_rep' | string;
  studentName: string;
  trackerSync: TrackerSync | string;
}

export interface RosterEntry {
  uid: string;
  name: string;
  matric: string;
  method: 'qr_verified' | 'manual_rep';
  receiptId: string;
  checkedInAt: number | null;
  trackerSync: string;
}

export interface BlockedEntry { id: string; name: string; reason: string; at: number | null }

/** Why a scan was refused — drives the message and icon on the scan page. */
export type ScanFailure =
  | 'expired' | 'invalid' | 'closed' | 'too_early' | 'outside_window'
  | 'duplicate' | 'device_in_use' | 'unauthenticated' | 'network' | 'unknown';

export class QrScanError extends Error {
  constructor(public reason: ScanFailure, message: string, public receipt?: QrReceipt) {
    super(message);
  }
}

// ── Device id (best-effort multi-account guard) ───────────────────────────────
// A random id kept in this browser. The server stores only an HMAC of it per
// class session and refuses a second ACCOUNT from the same id. It cannot stop a
// determined person who clears site data or uses a private window.
const DEVICE_KEY = 'swa_device_id';
let memoryDeviceId: string | null = null;

export function getDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_KEY);
    if (existing && existing.length >= 16) return existing;
    const fresh = makeId();
    localStorage.setItem(DEVICE_KEY, fresh);
    return fresh;
  } catch {
    // Storage blocked: fall back to an id that lives for this page session.
    if (!memoryDeviceId) memoryDeviceId = makeId();
    return memoryDeviceId;
  }
}

function makeId(): string {
  // randomUUID needs a secure context; getRandomValues works everywhere.
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

// ── QR payload <-> token ──────────────────────────────────────────────────────
// The printed QR holds a link, so the phone's own camera app also opens StudiByte
// on the scan page. The in-app scanner accepts the link or a bare token.
export const QR_SCAN_PATH = '/app/qr-attendance';

export function tokenToQrText(token: string, origin: string = window.location.origin): string {
  return `${origin}${QR_SCAN_PATH}?t=${encodeURIComponent(token)}`;
}

export function extractToken(scanned: string): string | null {
  const text = scanned.trim();
  if (!text) return null;
  try {
    const url = new URL(text);
    const t = url.searchParams.get('t');
    if (t && url.pathname.startsWith(QR_SCAN_PATH)) return t;
    return null;
  } catch {
    // Not a URL — accept a bare token.
    return /^[A-Za-z0-9]{10,40}\.\d{4}-\d{2}-\d{2}\.[A-Za-z0-9_-]{22}$/.test(text) ? text : null;
  }
}

// ── Student: scan ─────────────────────────────────────────────────────────────
const submitScanFn = httpsCallable<{ token: string; deviceId: string }, { receipt: QrReceipt }>(fns, 'qrSubmitScan');

export async function submitScan(token: string): Promise<QrReceipt> {
  try {
    const res = await submitScanFn({ token, deviceId: getDeviceId() });
    return res.data.receipt;
  } catch (error) {
    throw toScanError(error);
  }
}

function toScanError(error: unknown): QrScanError {
  const e = error as { code?: string; message?: string; details?: { reason?: string; receipt?: QrReceipt } };
  const reason = e?.details?.reason as ScanFailure | undefined;
  const message = typeof e?.message === 'string' && e.message.includes(' ') ? e.message : '';
  if (reason) return new QrScanError(reason, message || 'Check-in failed.', e.details?.receipt);
  if (e?.code === 'functions/unauthenticated') return new QrScanError('unauthenticated', 'Please sign in again.');
  if (e?.code === 'functions/unavailable' || e?.code === 'functions/deadline-exceeded') {
    return new QrScanError('network', 'Network problem. Check your connection and scan again.');
  }
  return new QrScanError('unknown', message || 'Something went wrong. Please try again.');
}

// ── Rep access ────────────────────────────────────────────────────────────────
const requestAccessFn = httpsCallable<{ note: string }, { status: RepStatus }>(fns, 'qrRequestRepAccess');
export const requestRepAccess = async (note: string) => (await requestAccessFn({ note })).data.status;

/** Live approval status for the signed-in student (null = never requested). */
export function subscribeRepStatus(cb: (status: RepStatus | null) => void): Unsubscribe {
  const uid = auth.currentUser?.uid;
  if (!uid) { cb(null); return () => {}; }
  return onSnapshot(
    doc(db, 'qrReps', uid),
    snap => cb(snap.exists() ? (snap.get('status') as RepStatus) : null),
    () => cb(null),
  );
}

// ── Rep: courses, code, session, roster ───────────────────────────────────────
const createCourseFn = httpsCallable<
  { courseCode: string; courseName: string; startTime: string; endTime: string }, { courseId: string }
>(fns, 'qrCreateCourse');
const getCodeFn = httpsCallable<{ courseId: string }, DailyCode>(fns, 'qrGetDailyCode');
const manageFn = httpsCallable<
  { courseId: string; action: 'close' | 'reopen' | 'regenerate' | 'setWindow'; startTime?: string; endTime?: string; saveAsDefault?: boolean },
  DailyCode
>(fns, 'qrManageSession');
const checkInFn = httpsCallable<{ courseId: string; student: string }, { uid: string; name: string; trackerSync: string }>(fns, 'qrRepCheckIn');

export const createCourse = async (input: { courseCode: string; courseName: string; startTime: string; endTime: string }) =>
  (await createCourseFn(input)).data.courseId;
export const getDailyCode = async (courseId: string) => (await getCodeFn({ courseId })).data;
export const manageSession = async (
  courseId: string,
  action: 'close' | 'reopen' | 'regenerate' | 'setWindow',
  extra: { startTime?: string; endTime?: string; saveAsDefault?: boolean } = {},
) => (await manageFn({ courseId, action, ...extra })).data;
export const repCheckIn = async (courseId: string, student: string) => (await checkInFn({ courseId, student })).data;

export function subscribeMyCourses(cb: (courses: QrCourse[]) => void, onError?: () => void): Unsubscribe {
  const uid = auth.currentUser?.uid;
  if (!uid) { cb([]); return () => {}; }
  return onSnapshot(
    query(collection(db, 'qrCourses'), where('repUid', '==', uid)),
    snap => cb(
      snap.docs
        .map(d => ({
          id: d.id,
          courseCode: String(d.get('courseCode') ?? ''),
          courseName: String(d.get('courseName') ?? ''),
          startTime: String(d.get('startTime') ?? ''),
          endTime: String(d.get('endTime') ?? ''),
        }))
        .sort((a, b) => a.courseCode.localeCompare(b.courseCode)),
    ),
    () => { cb([]); onError?.(); },
  );
}

export function subscribeRoster(courseId: string, date: string, cb: (rows: RosterEntry[]) => void): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'qrCourses', courseId, 'sessions', date, 'records'), orderBy('checkedInAt', 'desc')),
    snap => cb(snap.docs.map(d => ({
      uid: d.id,
      name: String(d.get('name') ?? 'Student'),
      matric: String(d.get('matric') ?? ''),
      method: d.get('method') === 'manual_rep' ? 'manual_rep' : 'qr_verified',
      receiptId: String(d.get('receiptId') ?? ''),
      checkedInAt: d.get('checkedInAt')?.toMillis?.() ?? null,
      trackerSync: String(d.get('trackerSync') ?? ''),
    }))),
    () => cb([]),
  );
}

export function subscribeBlocked(courseId: string, date: string, cb: (rows: BlockedEntry[]) => void): Unsubscribe {
  return onSnapshot(
    collection(db, 'qrCourses', courseId, 'sessions', date, 'blocked'),
    snap => cb(snap.docs.map(d => ({
      id: d.id,
      name: String(d.get('name') ?? 'Student'),
      reason: String(d.get('reason') ?? ''),
      at: d.get('at')?.toMillis?.() ?? null,
    }))),
    () => cb([]),
  );
}

/** Server-written HttpsError messages are sentences; anything else gets a generic line. */
export function describeQrError(error: unknown): string {
  const message = (error as { message?: string })?.message ?? '';
  return message.includes(' ') ? message : 'Something went wrong. Please try again.';
}

export const TRACKER_LABEL: Record<string, string> = {
  synced: 'Marked “Attended” in your attendance tracker',
  already_attended: 'Your tracker already showed “Attended” for today',
  no_matching_class: 'No matching course in your timetable, so your tracker was not changed',
  failed: 'Checked in, but your tracker could not be updated — mark it manually',
  pending: 'Updating your attendance tracker…',
};
