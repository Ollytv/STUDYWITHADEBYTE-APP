// firebase-functions/src/qrCommon.ts
//
// Pure helpers + shared guards for QR class attendance. Kept free of Firestore
// side effects where possible so the token / window / matching logic can be
// unit tested without an emulator.
import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { HttpsError, CallableRequest } from 'firebase-functions/v2/https';
import { db } from './admin';

export const QR_REGION = 'europe-west2';
export const QR_OPTIONS = { region: QR_REGION, maxInstances: 10 };

const DAY_MS = 86_400_000;
const LAGOS_OFFSET_MS = 3_600_000; // Africa/Lagos is UTC+1, no DST

/** Minutes before the class start / after the class end that scans still count. */
export const WINDOW_EARLY_MIN = 15;
export const WINDOW_LATE_MIN = 30;

// ───────────────────────── Dates ─────────────────────────
export function lagosDate(ms: number = Date.now()): string {
  return new Date(ms + LAGOS_OFFSET_MS).toISOString().slice(0, 10);
}

/** End of the Lagos calendar day that `ms` falls in, as epoch ms. */
export function lagosDayEnd(ms: number = Date.now()): number {
  return Math.floor((ms + LAGOS_OFFSET_MS) / DAY_MS) * DAY_MS + DAY_MS - LAGOS_OFFSET_MS;
}

export const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Epoch ms of HH:mm on the Lagos calendar day `date` (YYYY-MM-DD). */
export function lagosTimeMs(date: string, hhmm: string): number {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = hhmm.split(':').map(Number);
  return Date.UTC(y, m - 1, d, hh, mm) - LAGOS_OFFSET_MS;
}

export interface ScanWindow { opensAt: number; closesAt: number }

export function scanWindow(date: string, startTime: string, endTime: string): ScanWindow {
  return {
    opensAt: lagosTimeMs(date, startTime) - WINDOW_EARLY_MIN * 60_000,
    closesAt: lagosTimeMs(date, endTime) + WINDOW_LATE_MIN * 60_000,
  };
}

// ───────────────────────── Tokens ─────────────────────────
// QR payload token:  <courseId>.<YYYY-MM-DD>.<sig>
// sig = base64url(HMAC-SHA256(courseSecret, `${courseId}.${date}.${nonce}`))[0..22]
// The date is inside the signed message, so a new code exists every day and an
// old printout cannot be replayed. `nonce` lives on the session doc and lets the
// rep invalidate a leaked code by regenerating it.
const SIG_LEN = 22;

export function newSecret(): string {
  return randomBytes(32).toString('base64url');
}
export function newNonce(): string {
  return randomBytes(9).toString('base64url');
}

function sign(secret: string, courseId: string, date: string, nonce: string): string {
  return createHmac('sha256', secret).update(`${courseId}.${date}.${nonce}`).digest('base64url').slice(0, SIG_LEN);
}

export function makeToken(secret: string, courseId: string, date: string, nonce: string): string {
  return `${courseId}.${date}.${sign(secret, courseId, date, nonce)}`;
}

export interface ParsedToken { courseId: string; date: string; sig: string }

export function parseToken(raw: unknown): ParsedToken | null {
  if (typeof raw !== 'string' || raw.length > 200) return null;
  const parts = raw.trim().split('.');
  if (parts.length !== 3) return null;
  const [courseId, date, sig] = parts;
  if (!/^[A-Za-z0-9]{10,40}$/.test(courseId)) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  if (!/^[A-Za-z0-9_-]{22}$/.test(sig)) return null;
  return { courseId, date, sig };
}

export function verifySig(secret: string, parsed: ParsedToken, nonce: string): boolean {
  const expected = Buffer.from(sign(secret, parsed.courseId, parsed.date, nonce));
  const given = Buffer.from(parsed.sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/** Server-side device fingerprint: the raw client device id never gets stored. */
export function deviceHash(secret: string, deviceId: string): string {
  return createHmac('sha256', secret).update(`device:${deviceId}`).digest('hex').slice(0, 32);
}

/** Deterministic receipt id, so a repeat scan can show the same receipt. */
export function receiptId(secret: string, courseId: string, date: string, uid: string): string {
  const h = createHmac('sha256', secret).update(`receipt:${courseId}.${date}.${uid}`).digest('hex').toUpperCase();
  return `QR-${h.slice(0, 4)}-${h.slice(4, 8)}`;
}

// ───────────────────────── Course matching ─────────────────────────
export function normCode(code: string): string {
  return String(code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export interface ClassLite {
  id: string;
  courseCode: string;
  day?: string;
  semester?: string;
  academicYear?: string;
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export function lagosDayName(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return DAY_NAMES[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

/**
 * Pick the student's timetable entry that a QR check-in should mark.
 * Same normalised course code; prefer the current semester/year, then the entry
 * scheduled on that weekday; otherwise the first match.
 */
export function pickClass(
  classes: ClassLite[],
  courseCode: string,
  date: string,
  semester?: string,
  academicYear?: string,
): ClassLite | null {
  const code = normCode(courseCode);
  if (!code) return null;
  let matches = classes.filter((c) => normCode(c.courseCode) === code);
  if (matches.length === 0) return null;
  if (semester && academicYear) {
    const current = matches.filter((c) => c.semester === semester && c.academicYear === academicYear);
    if (current.length > 0) matches = current;
  }
  const dayName = lagosDayName(date);
  return matches.find((c) => c.day === dayName) ?? matches[0];
}

// ───────────────────────── Guards ─────────────────────────
export function requireSignedIn(request: CallableRequest): string {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Please sign in to continue.');
  return request.auth.uid;
}

/** Caller must have an approved qrReps/{uid} doc (granted by an admin). */
export async function requireApprovedRep(request: CallableRequest): Promise<string> {
  const uid = requireSignedIn(request);
  const snap = await db.collection('qrReps').doc(uid).get();
  if (!snap.exists || snap.get('status') !== 'approved') {
    throw new HttpsError('permission-denied', 'Course rep access has not been approved for this account.');
  }
  return uid;
}

export function requireString(value: unknown, field: string, max: number): string {
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > max) {
    throw new HttpsError('invalid-argument', `${field} is required (max ${max} characters).`);
  }
  return value.trim();
}

export function requireCourseId(value: unknown): string {
  if (typeof value !== 'string' || !/^[A-Za-z0-9]{10,40}$/.test(value)) {
    throw new HttpsError('invalid-argument', 'A valid course id is required.');
  }
  return value;
}

export function failure(code: 'failed-precondition' | 'already-exists' | 'permission-denied' | 'not-found', message: string, reason: string, extra: Record<string, unknown> = {}): HttpsError {
  return new HttpsError(code, message, { reason, ...extra });
}
