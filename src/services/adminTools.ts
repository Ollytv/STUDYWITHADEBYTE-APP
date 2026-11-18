// src/services/adminTools.ts
//
// Client wrappers for the admin-panel Cloud Functions (firebase-functions/src/adminTools.ts).
// Every function re-checks admins/{uid} on the server, so this file is only a convenience layer.
import { getApp } from 'firebase/app';
import { getFunctions, httpsCallable } from 'firebase/functions';

// Same region as the database and the messaging functions.
const functions = getFunctions(getApp(), 'europe-west2');

export interface BillingConfig { paymentsEnabled: boolean; premiumEnforced: boolean }

export interface AdminOverview {
  billing: BillingConfig;
  stats: {
    totalUsers: number;
    activePremium: number;
    activeTrials: number;
    activePaid: number;
    activeGranted: number;
    paidOrders: number;
  };
  revenue: {
    currency: string;
    today: number;
    last7: number;
    last30: number;
    allTime: number;
    daily: { date: string; amount: number; count: number }[];
    recent: { orderId: string; uid: string; amount: number; paidAt: number }[];
  };
  expiringSoon: { uid: string; premiumUntil: number; source: string }[];
}

export interface AdminUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  disabled: boolean;
  createdAt: string | null;
  lastSignInAt: string | null;
  username: string | null;
  entitlement: { active: boolean; premiumUntil: number | null; trialUsed: boolean; source: string | null };
}

const getOverviewCall   = httpsCallable<void, AdminOverview>(functions, 'adminGetOverview');
const setBillingCall    = httpsCallable<Partial<BillingConfig>, { billing: BillingConfig }>(functions, 'adminSetBilling');
const findUserCall      = httpsCallable<{ query: string }, AdminUser>(functions, 'adminFindUser');
const grantCall         = httpsCallable<{ uid: string; days: number }, { premiumUntil: number }>(functions, 'adminGrantPremium');
const revokeCall        = httpsCallable<{ uid: string }, { success: boolean }>(functions, 'adminRevokePremium');
const verifyEmailCall   = httpsCallable<{ uid: string }, { success: boolean }>(functions, 'adminVerifyEmail');
const setDisabledCall   = httpsCallable<{ uid: string; disabled: boolean }, { success: boolean }>(functions, 'adminSetUserDisabled');

export const getOverview     = async () => (await getOverviewCall()).data;
export const setBilling      = async (patch: Partial<BillingConfig>) => (await setBillingCall(patch)).data.billing;
export const findUser        = async (query: string) => (await findUserCall({ query })).data;
export const grantPremium    = async (uid: string, days: number) => (await grantCall({ uid, days })).data.premiumUntil;
export const revokePremium   = async (uid: string) => { await revokeCall({ uid }); };
export const verifyUserEmail = async (uid: string) => { await verifyEmailCall({ uid }); };
export const setUserDisabled = async (uid: string, disabled: boolean) => { await setDisabledCall({ uid, disabled }); };

/** Server-written HttpsError messages are sentences; anything else gets a generic line. */
export function describeAdminError(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  return message.includes(' ') ? message : 'Something went wrong. Please try again.';
}
