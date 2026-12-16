// src/services/consent.ts
//
// Age check and account consent.
//
// What is stored: users/{uid}/meta/consent  ->  { ageBand, guardianConfirmed,
//   termsVersion, privacyVersion, acceptedAt }.
// What is NOT stored: the date of birth. It is used once, in the browser, to work
// out an age group, and then discarded (data minimisation).
//
// Rules applied
//   under 13   Cannot create an account. Nothing is kept.
//   13 - 17    Needs a parent/guardian confirmation (Nigeria's NDPA treats under-18s
//              as children and expects parental consent).
//   18+        Accepts the Terms and Privacy Policy.
//
// NOTE: a browser-side age screen is a "neutral age gate", not identity
// verification. It is the standard first line of defence; see SECURITY-CHANGES.md.

import { doc, getDoc, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { deleteUser, signOut } from 'firebase/auth';
import { auth, db } from './firebase';

export const TERMS_VERSION = '2026-12-05';
export const PRIVACY_VERSION = '2026-12-05';
export const MIN_AGE = 13;
export const ADULT_AGE = 18;

export type AgeBand = 'under13' | '13-17' | '18+';

export interface AccountConsent {
  ageBand: AgeBand;
  guardianConfirmed: boolean;
  termsVersion: string;
  privacyVersion: string;
}

/** Age in whole years from a YYYY-MM-DD date, or null if the date is missing/invalid/in the future. */
export function ageFromDob(dob: string, now: Date = new Date()): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) return null;
  const [y, m, d] = dob.split('-').map(Number);
  const birth = new Date(y, m - 1, d);
  // Reject impossible dates such as 2010-02-31 (JS would silently roll them over).
  if (birth.getFullYear() !== y || birth.getMonth() !== m - 1 || birth.getDate() !== d) return null;
  if (y < 1900 || birth > now) return null;
  let age = now.getFullYear() - y;
  const hadBirthday =
    now.getMonth() > m - 1 || (now.getMonth() === m - 1 && now.getDate() >= d);
  if (!hadBirthday) age -= 1;
  return age;
}

export function ageBandFor(age: number): AgeBand {
  if (age < MIN_AGE) return 'under13';
  if (age < ADULT_AGE) return '13-17';
  return '18+';
}

// ── "Too young" memory ───────────────────────────────────────────────────────
// Stops someone who was just told they are too young from simply going back and
// typing a different birth date. Local to this browser by design.
const BLOCK_KEY = 'sb_age_blocked';
export function markUnderageBlocked(): void {
  try { window.localStorage.setItem(BLOCK_KEY, String(Date.now())); } catch { /* storage blocked */ }
}
export function isUnderageBlocked(): boolean {
  try { return window.localStorage.getItem(BLOCK_KEY) !== null; } catch { return false; }
}

// ── Firestore ────────────────────────────────────────────────────────────────
const consentRef = (uid: string) => doc(db, 'users', uid, 'meta', 'consent');

export async function getAccountConsent(uid: string): Promise<AccountConsent | null> {
  const snap = await getDoc(consentRef(uid));
  if (!snap.exists()) return null;
  const d = snap.data();
  if (d.ageBand !== 'under13' && d.ageBand !== '13-17' && d.ageBand !== '18+') return null;
  return {
    ageBand: d.ageBand,
    guardianConfirmed: d.guardianConfirmed === true,
    termsVersion: String(d.termsVersion ?? ''),
    privacyVersion: String(d.privacyVersion ?? ''),
  };
}

export async function recordAccountConsent(
  uid: string,
  input: { ageBand: Exclude<AgeBand, 'under13'>; guardianConfirmed: boolean },
): Promise<void> {
  await setDoc(consentRef(uid), {
    ageBand: input.ageBand,
    guardianConfirmed: input.ageBand === '13-17' ? input.guardianConfirmed === true : false,
    termsVersion: TERMS_VERSION,
    privacyVersion: PRIVACY_VERSION,
    acceptedAt: serverTimestamp(),
  });
}

/**
 * Called when a signed-in new user turns out to be under 13 (for example after
 * "Sign in with Google"). Removes what we created and signs them out. If the
 * browser refuses to delete the auth account (needs a recent sign-in), we still
 * sign out and report it so the caller can tell the user we will remove it.
 */
export const UNDERAGE_NOTICE_KEY = 'sb_underage_notice';
export const UNDERAGE_NOTICE_EVENT = 'sb:underage-notice';

export async function removeUnderageAccount(): Promise<'deleted' | 'signed-out-only'> {
  markUnderageBlocked();
  // Leave a note for <UnderageNotice />: signing out swaps the whole screen, so the
  // explanation has to live outside the page that is being replaced.
  try { window.sessionStorage.setItem(UNDERAGE_NOTICE_KEY, '1'); } catch { /* storage blocked */ }
  const user = auth.currentUser;
  let result: 'deleted' | 'signed-out-only' = 'signed-out-only';
  if (user) {
    try {
      await deleteDoc(doc(db, 'users', user.uid)).catch(() => undefined);
      await deleteUser(user);
      result = 'deleted';
    } catch {
      await signOut(auth).catch(() => undefined);
    }
  }
  window.dispatchEvent(new Event(UNDERAGE_NOTICE_EVENT));
  return result;
}
