"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createPremiumCheckout = exports.startTrial = void 0;
/**
 * functions/src/premium.ts
 *
 * Callable functions used by the web app:
 *   - startTrial()             -> grants the one-time 7-day free trial
 *   - createPremiumCheckout()  -> creates a Bachs hosted checkout for 1 month (₦999)
 *
 * Install:
 *   1. Save as functions/src/premium.ts
 *   2. In functions/src/index.ts add:
 *        export { startTrial, createPremiumCheckout } from "./premium";
 *   3. Create the secret BACHS_API_KEY (Google Cloud Console -> Secret Manager).
 *   4. firebase deploy --only functions
 */
const node_crypto_1 = require("node:crypto");
const app_1 = require("firebase-admin/app");
const firestore_1 = require("firebase-admin/firestore");
const params_1 = require("firebase-functions/params");
const https_1 = require("firebase-functions/v2/https");
if (!(0, app_1.getApps)().length)
    (0, app_1.initializeApp)();
const db = (0, firestore_1.getFirestore)();
// ===================== BACHS API KEY =====================
// Stored in Google Secret Manager as BACHS_API_KEY (sk_sandbox_... while testing,
// sk_live_... in production). NEVER put the key in this file or in the repo.
// =========================================================
const bachsApiKey = (0, params_1.defineSecret)("BACHS_API_KEY");
// Product IDs are not secret, but sandbox and live products differ.
// Override at deploy time for production: set BACHS_PRODUCT_ID in functions/.env
const productId = (0, params_1.defineString)("BACHS_PRODUCT_ID", { default: "prod_c5bb49a9ff89464295dc" });
const TRIAL_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const SITE = "https://studibyte.space";
function requireVerifiedUser(auth) {
    if (!auth)
        throw new https_1.HttpsError("unauthenticated", "Sign in first.");
    if (auth.token.email_verified !== true || typeof auth.token.email !== "string") {
        throw new https_1.HttpsError("failed-precondition", "Verify your email first.");
    }
    return { uid: auth.uid, email: auth.token.email, name: auth.token.name || "StudiByte user" };
}
/** One-time 7-day free trial. Written only here (Admin SDK); clients cannot grant it. */
exports.startTrial = (0, https_1.onCall)(async (request) => {
    const { uid } = requireVerifiedUser(request.auth);
    const ref = db.doc(`entitlements/${uid}`);
    const premiumUntil = await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        if (snap.exists && snap.get("trialUsed") === true) {
            throw new https_1.HttpsError("already-exists", "Free trial already used.");
        }
        const current = snap.exists ? snap.get("premiumUntil") : undefined;
        const base = current ? Math.max(Date.now(), current.toMillis()) : Date.now();
        const until = firestore_1.Timestamp.fromMillis(base + TRIAL_DAYS * DAY_MS);
        tx.set(ref, { premiumUntil: until, trialUsed: true, updatedAt: firestore_1.Timestamp.now(), source: "trial" }, { merge: true });
        return until;
    });
    return { premiumUntil: premiumUntil.toMillis() };
});
/** Creates a hosted Bachs checkout for the user's own account and returns its URL. */
exports.createPremiumCheckout = (0, https_1.onCall)({ secrets: [bachsApiKey] }, async (request) => {
    const { uid, email, name } = requireVerifiedUser(request.auth);
    const apiKey = bachsApiKey.value();
    const base = apiKey.startsWith("sk_sandbox_") ? "https://sandbox-api.bachs.io" : "https://api.bachs.io";
    // Local order first: the webhook matches the payment to this record.
    const orderId = (0, node_crypto_1.randomUUID)();
    const orderRef = db.doc(`orders/${orderId}`);
    await orderRef.set({
        uid,
        status: "pending",
        productId: productId.value(),
        createdAt: firestore_1.Timestamp.now(),
    });
    // TODO(confirm): field names against https://docs.bachs.io API reference for checkout sessions.
    const res = await fetch(`${base}/v1/checkout-sessions`, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
            "Idempotency-Key": orderId,
        },
        body: JSON.stringify({
            customer: { email, name },
            product_cart: [{ product_id: productId.value(), quantity: 1 }],
            reference: orderId,
            metadata: { user_id: uid, order_id: orderId },
            success_url: `${SITE}/premium?checkout=success`, // display only; access is granted by the webhook
            cancel_url: `${SITE}/premium?checkout=cancelled`,
        }),
    });
    if (!res.ok) {
        await orderRef.update({ status: "failed", httpStatus: res.status });
        throw new https_1.HttpsError("internal", "Could not start checkout. Try again.");
    }
    const session = (await res.json());
    if (!session.checkout_url) {
        await orderRef.update({ status: "failed" });
        throw new https_1.HttpsError("internal", "Could not start checkout. Try again.");
    }
    await orderRef.update({ checkoutId: session.checkout_id ?? null });
    return { checkoutUrl: session.checkout_url };
});
//# sourceMappingURL=premium.js.map