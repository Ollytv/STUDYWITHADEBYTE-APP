// src/services/auth.ts
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  GoogleAuthProvider,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  updateProfile,
  sendPasswordResetEmail,
  sendEmailVerification,
  User,
} from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from './firebase';
import { cleanLine, passwordProblem } from '../utils/sanitize';
import { recordAccountConsent, type AgeBand } from './consent';

export type AuthUser = User;

/**
 * Thrown for input problems we detect ourselves (bad email, empty password...).
 * The `code` lets the store show `message` to the student as written. A plain
 * Error has no code and used to fall through to a generic "Something went wrong".
 */
export class AuthValidationError extends Error {
  readonly code = 'app/validation';
  constructor(message: string) {
    super(message);
    this.name = 'AuthValidationError';
  }
}

/** Runs a non-critical step. Failure is logged, never thrown, so it cannot undo a sign-in that already worked. */
async function bestEffort(label: string, task: () => Promise<unknown>): Promise<void> {
  try {
    await task();
  } catch (e) {
    console.warn(`[Auth] ${label} failed (continuing):`, e);
  }
}

// ── Input validation constants ────────────────────────────────────────────────
// Applied here (service layer) as a second line of defence after UI validation.
const EMAIL_REGEX  = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_EMAIL_LEN    = 254;  // RFC 5321
// Password rules live in utils/sanitize.ts (passwordProblem). The password is hashed by
// Firebase Authentication on Google's servers; this app never stores or logs it.
const MAX_NAME_LEN     = 100;

function validateEmail(email: string): void {
  const trimmed = email.trim();
  if (!trimmed)                         throw new AuthValidationError('Email is required.');
  if (trimmed.length > MAX_EMAIL_LEN)   throw new AuthValidationError('Email address is too long.');
  if (!EMAIL_REGEX.test(trimmed))       throw new AuthValidationError('Please enter a valid email address.');
}

function validatePassword(password: string, email: string): void {
  const problem = passwordProblem(password, email);
  if (problem) throw new AuthValidationError(problem);
}

function validateFullName(name: string): void {
  const trimmed = name.trim();
  if (!trimmed)                       throw new AuthValidationError('Full name is required.');
  if (trimmed.length > MAX_NAME_LEN)  throw new AuthValidationError('Name must be under 100 characters.');
  // Reject names that look like script injections (angle brackets, script tags)
  if (/<[^>]*>/.test(trimmed))        throw new AuthValidationError('Name contains invalid characters.');
}

// ── Sanitise a string for safe storage ───────────────────────────────────────
// Strips leading/trailing whitespace and collapses internal runs of whitespace.
function sanitise(value: string): string {
  // Also strips control, zero-width and bidi-override characters (name spoofing).
  return cleanLine(value, MAX_NAME_LEN);
}

// ── Sign Up ───────────────────────────────────────────────────────────────────
export interface SignUpConsent {
  ageBand: Exclude<AgeBand, 'under13'>;
  guardianConfirmed: boolean;
}

export async function signUp(
  email: string,
  password: string,
  fullName: string,
  consent?: SignUpConsent,
): Promise<AuthUser> {
  // Validate all inputs before any Firebase call
  validateEmail(email);
  validatePassword(password, email);
  validateFullName(fullName);

  const safeEmail    = email.trim().toLowerCase();
  const safeName     = sanitise(fullName);

  const cred = await createUserWithEmailAndPassword(auth, safeEmail, password);

  // The account now exists. Everything below is best-effort: if one step fails
  // the student must not see an error for an account that was created, or their
  // retry would fail with "email already in use".

  // Set display name on Firebase Auth profile
  await bestEffort('updateProfile', () => updateProfile(cred.user, { displayName: safeName }));

  // Send email verification so only real email addresses can use the app
  // (non-fatal — user can request a new verification email later)
  await bestEffort('sendEmailVerification', () => sendEmailVerification(cred.user));

  // Create the user's root document in Firestore.
  // Only store the minimum required fields — no password, no session data.
  await bestEffort('create user document', () =>
    setDoc(doc(db, 'users', cred.user.uid), {
      uid:         cred.user.uid,
      email:       safeEmail,
      fullName:    safeName,
      createdAt:   serverTimestamp(),
      institution: 'POLYIBADAN',
    }),
  );

  // Record the age group + terms acceptance. If this write fails the first screen
  // after sign-up asks for it again, so consent is never silently skipped.
  if (consent) {
    await bestEffort('record consent', () => recordAccountConsent(cred.user.uid, consent));
  }

  return cred.user;
}

// ── Sign In with Google ────────────────────────────────────────────────────
// Popup by default: it is a single async call the caller can await like
// signIn/signUp. Popups do not work in an iPhone home-screen app, and some
// browsers block them, so in those cases we switch to a full-page redirect.
// The redirect leaves the page, so signInWithGoogle() resolves with null and
// completeGoogleRedirect() finishes the sign-in when the app loads again.
// Firestore user doc is created only on first sign-in; on repeat sign-ins we
// leave the existing doc untouched so we never overwrite fields the user
// has since edited (fullName, institution, etc.) with stale Google data.
const googleProvider = new GoogleAuthProvider();

/** Popup failures that a full-page redirect gets around. */
const REDIRECT_FALLBACK_CODES = new Set([
  'auth/popup-blocked',
  'auth/operation-not-supported-in-this-environment',
]);

/** True inside an iPhone/iPad "Add to Home Screen" app, where popups do not work. */
function isIosHomeScreenApp(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const legacyFlag = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const standalone = window.matchMedia?.('(display-mode: standalone)')?.matches === true;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); // iPadOS reports as a Mac
  return ios && (legacyFlag || standalone);
}

/** Creates users/{uid} on first Google sign-in. Best-effort: sign-in has already succeeded. */
async function ensureGoogleUserDocument(user: AuthUser): Promise<void> {
  await bestEffort('create user document', async () => {
    const userRef = doc(db, 'users', user.uid);
    const existing = await getDoc(userRef);
    if (!existing.exists()) {
      await setDoc(userRef, {
        uid:         user.uid,
        email:       user.email ?? '',
        fullName:    sanitise(user.displayName ?? ''),
        createdAt:   serverTimestamp(),
        institution: 'POLYIBADAN',
      });
    }
  });
}

/** Resolves with the user after a popup sign-in, or null when the page is redirecting to Google. */
export async function signInWithGoogle(): Promise<AuthUser | null> {
  if (isIosHomeScreenApp()) {
    await signInWithRedirect(auth, googleProvider);
    return null;
  }

  let cred: Awaited<ReturnType<typeof signInWithPopup>>;
  try {
    cred = await signInWithPopup(auth, googleProvider);
  } catch (e) {
    const code = (e as { code?: string } | null)?.code ?? '';
    if (REDIRECT_FALLBACK_CODES.has(code)) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw e; // includes the user closing the popup; the store treats that as a non-error
  }

  await ensureGoogleUserDocument(cred.user);
  return cred.user;
}

/**
 * Call once at app start. If the page was opened by coming back from Google after a
 * redirect sign-in, this finishes it (creates the user doc) and returns the user.
 * Returns null on a normal page load. Throws if the redirect sign-in failed.
 */
export async function completeGoogleRedirect(): Promise<AuthUser | null> {
  const cred = await getRedirectResult(auth);
  if (!cred) return null;
  await ensureGoogleUserDocument(cred.user);
  return cred.user;
}

// ── Sign In ───────────────────────────────────────────────────────────────────
export async function signIn(email: string, password: string): Promise<AuthUser> {
  // Validate inputs before calling Firebase (avoids an unnecessary network round-trip)
  validateEmail(email);
  if (!password) throw new AuthValidationError('Password is required.');

  const cred = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password);
  return cred.user;
}

// ── Sign Out ──────────────────────────────────────────────────────────────────
export async function signOut(): Promise<void> {
  await firebaseSignOut(auth);
}

// ── Password Reset ────────────────────────────────────────────────────────────
// Intentionally returns void whether the email exists or not — prevents
// user enumeration (an attacker cannot tell if an email is registered).
export async function resetPassword(email: string): Promise<void> {
  validateEmail(email);
  // Firebase already handles the "email not found" case gracefully (no error thrown),
  // which naturally prevents user enumeration.
  await sendPasswordResetEmail(auth, email.trim().toLowerCase());
}

// ── Resend email verification ─────────────────────────────────────────────────
export async function resendVerificationEmail(): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new AuthValidationError('No signed-in user.');
  if (user.emailVerified) return; // already verified, nothing to do
  await sendEmailVerification(user);
}

// ── Auth State Listener ───────────────────────────────────────────────────────
export function onAuthChange(callback: (user: AuthUser | null) => void): () => void {
  return onAuthStateChanged(auth, async (user) => {
    if (!user) {
      callback(null);
      return;
    }
    try {
      // Forces Firebase to re-fetch the latest account state from the
      // server instead of trusting whatever was cached locally — required
      // for profile changes to propagate correctly across devices/tabs.
      await user.reload();
    } catch (e) {
      const code = (e as { code?: string } | null)?.code ?? '';
      // Account deleted, disabled or session revoked: don't leave a half-signed-in "zombie" session.
      if (code === 'auth/user-not-found' || code === 'auth/user-disabled' || code === 'auth/user-token-expired') {
        console.warn('[Auth] Session is no longer valid, signing out:', code);
        await firebaseSignOut(auth).catch(() => undefined);
        callback(null);
        return;
      }
      console.warn('[Auth] user.reload() failed, continuing with cached user:', e);
    }
    // Use auth.currentUser (not the stale `user` param) — reload() may
    // replace the underlying user object internally.
    callback(auth.currentUser);
  });
}

// ── Get current user ──────────────────────────────────────────────────────────
export function getCurrentUser(): AuthUser | null {
  return auth.currentUser;
}