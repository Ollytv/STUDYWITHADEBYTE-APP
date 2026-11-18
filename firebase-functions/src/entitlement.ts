// firebase-functions/src/entitlement.ts
//
// Server-side source of truth for "is this user premium?" and the two admin
// switches stored in config/billing:
//   paymentsEnabled  – false hides/blocks new checkouts (existing premium keeps working)
//   premiumEnforced  – false makes every premium feature free for everyone
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';

if (getApps().length === 0) initializeApp();

export interface BillingConfig {
  paymentsEnabled: boolean;
  premiumEnforced: boolean;
}

const DEFAULTS: BillingConfig = { paymentsEnabled: true, premiumEnforced: true };
const CACHE_MS = 15_000;
let cache: { value: BillingConfig; at: number } | null = null;

export function invalidateBillingCache(): void {
  cache = null;
}

export async function getBillingConfig(): Promise<BillingConfig> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.value;
  const snap = await getFirestore().doc('config/billing').get();
  const data = snap.data();
  const value: BillingConfig = {
    paymentsEnabled: data?.paymentsEnabled !== false,
    premiumEnforced: data?.premiumEnforced !== false,
  };
  cache = { value, at: Date.now() };
  return value;
}

export async function isPremiumActive(uid: string): Promise<boolean> {
  const config = await getBillingConfig();
  if (!config.premiumEnforced) return true; // free-for-all mode
  const snap = await getFirestore().doc(`entitlements/${uid}`).get();
  const until = snap.get('premiumUntil') as Timestamp | undefined;
  return !!until && until.toMillis() > Date.now();
}

/** Throws a student-friendly HttpsError unless the user currently has premium. */
export async function requirePremium(uid: string, action: string): Promise<void> {
  if (await isPremiumActive(uid)) return;
  throw new HttpsError(
    'permission-denied',
    `${action} is a Premium feature. Open More, then Premium to start your free trial.`,
  );
}
