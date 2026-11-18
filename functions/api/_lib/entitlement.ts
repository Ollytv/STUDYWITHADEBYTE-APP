// functions/api/_lib/entitlement.ts
//
// Server-side premium check for the AI gateway. The UI lock is only a
// convenience; this is the real gate.
//
// How it works without a service account: the request already carries the
// student's Firebase ID token, and verifyFirebaseToken() has just proven it
// is genuine. We read the student's OWN entitlement (and the public billing
// switch) through the Firestore REST API using that same token, so Firestore
// security rules apply exactly as they do in the app:
//   entitlements/{uid}  -> readable only by that student, written only by the backend
//   config/billing      -> readable by any signed-in student, written only by the backend

import { Env } from './types';

export class PremiumError extends Error {
  constructor(message = 'The AI Study Assistant is a Premium feature. Open More, then Premium to start your free trial.') {
    super(message);
    this.name = 'PremiumError';
  }
}

const CACHE_SECONDS = 60; // Workers KV minimum TTL

interface FirestoreDoc {
  fields?: Record<string, { booleanValue?: boolean; timestampValue?: string }>;
}

async function readDoc(path: string, token: string, env: Env): Promise<FirestoreDoc | null> {
  const url =
    `https://firestore.googleapis.com/v1/projects/${env.VITE_FIREBASE_PROJECT_ID}` +
    `/databases/(default)/documents/${path}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Firestore read of ${path} failed with ${res.status}`);
  return (await res.json()) as FirestoreDoc;
}

async function isPremiumFresh(token: string, uid: string, env: Env): Promise<boolean> {
  const [config, entitlement] = await Promise.all([
    readDoc('config/billing', token, env),
    readDoc(`entitlements/${uid}`, token, env),
  ]);

  // Admin switch: premium features are free for everyone only when explicitly set to false.
  if (config?.fields?.premiumEnforced?.booleanValue === false) return true;

  const until = entitlement?.fields?.premiumUntil?.timestampValue;
  return !!until && Date.parse(until) > Date.now();
}

/**
 * Throws PremiumError unless the student currently has premium (or the admin
 * has switched enforcement off). Any other thrown error means "could not
 * verify" and the caller should fail closed.
 */
export async function requirePremium(request: Request, uid: string, env: Env): Promise<void> {
  const header = request.headers.get('Authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) throw new PremiumError();

  const cacheKey = `premium:${uid}`;
  try {
    const cached = await env.RATE_LIMIT_KV.get(cacheKey);
    if (cached === 'yes') return;
    if (cached === 'no') throw new PremiumError();
  } catch (err) {
    if (err instanceof PremiumError) throw err;
    // KV unavailable: fall through to a live check.
  }

  const premium = await isPremiumFresh(token, uid, env);
  try {
    await env.RATE_LIMIT_KV.put(cacheKey, premium ? 'yes' : 'no', { expirationTtl: CACHE_SECONDS });
  } catch {
    // Caching is best-effort only.
  }
  if (!premium) throw new PremiumError();
}
