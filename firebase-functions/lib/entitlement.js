"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.invalidateBillingCache = invalidateBillingCache;
exports.getBillingConfig = getBillingConfig;
exports.isPremiumActive = isPremiumActive;
exports.requirePremium = requirePremium;
// firebase-functions/src/entitlement.ts
//
// Server-side source of truth for "is this user premium?" and the two admin
// switches stored in config/billing:
//   paymentsEnabled  – false hides/blocks new checkouts (existing premium keeps working)
//   premiumEnforced  – false makes every premium feature free for everyone
const app_1 = require("firebase-admin/app");
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
if ((0, app_1.getApps)().length === 0)
    (0, app_1.initializeApp)();
const DEFAULTS = { paymentsEnabled: true, premiumEnforced: true };
const CACHE_MS = 15_000;
let cache = null;
function invalidateBillingCache() {
    cache = null;
}
async function getBillingConfig() {
    if (cache && Date.now() - cache.at < CACHE_MS)
        return cache.value;
    const snap = await (0, firestore_1.getFirestore)().doc('config/billing').get();
    const data = snap.data();
    const value = {
        paymentsEnabled: data?.paymentsEnabled !== false,
        premiumEnforced: data?.premiumEnforced !== false,
    };
    cache = { value, at: Date.now() };
    return value;
}
async function isPremiumActive(uid) {
    const config = await getBillingConfig();
    if (!config.premiumEnforced)
        return true; // free-for-all mode
    const snap = await (0, firestore_1.getFirestore)().doc(`entitlements/${uid}`).get();
    const until = snap.get('premiumUntil');
    return !!until && until.toMillis() > Date.now();
}
/** Throws a student-friendly HttpsError unless the user currently has premium. */
async function requirePremium(uid, action) {
    if (await isPremiumActive(uid))
        return;
    throw new https_1.HttpsError('permission-denied', `${action} is a Premium feature. Open More, then Premium to start your free trial.`);
}
//# sourceMappingURL=entitlement.js.map