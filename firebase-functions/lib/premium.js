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
const firebase_functions_1 = require("firebase-functions");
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
const productId = (0, params_1.defineString)("BACHS_PRODUCT_ID", { default: "prod_bc9fa35ff8f14b4ba92c" });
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
async function createCheckoutHandler(request) {
    const { uid, email, name } = requireVerifiedUser(request.auth);
    const apiKey = bachsApiKey.value().trim();
    const isSandbox = apiKey.startsWith("sk_sandbox_");
    const base = isSandbox ? "https://sandbox-api.bachs.io" : "https://api.bachs.io";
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
    let res;
    try {
        res = await fetch(`${base}/v1/checkout-sessions`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${apiKey}`,
                "Content-Type": "application/json",
                Accept: "application/json",
                "User-Agent": "StudiByte-Functions/1.0 (+https://studibyte.space)",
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
    }
    catch (err) {
        firebase_functions_1.logger.error("createPremiumCheckout: network error calling Bachs", { orderId, base, err: String(err) });
        await orderRef.update({ status: "failed", error: String(err) });
        throw new https_1.HttpsError("internal", "Could not start checkout. Try again.");
    }
    if (!res.ok) {
        // The real reason is in Bachs's response body. Log it (never the API key).
        const body = (await res.text().catch(() => "")).slice(0, 1000);
        firebase_functions_1.logger.error("createPremiumCheckout: Bachs rejected the request", {
            orderId,
            base,
            mode: isSandbox ? "sandbox" : "live",
            productId: productId.value(),
            httpStatus: res.status,
            body,
        });
        await orderRef.update({ status: "failed", httpStatus: res.status, errorBody: body });
        throw new https_1.HttpsError("internal", "Could not start checkout. Try again.");
    }
    const session = (await res.json());
    if (!session.checkout_url) {
        firebase_functions_1.logger.error("createPremiumCheckout: Bachs response had no checkout_url", {
            orderId,
            keys: Object.keys(session ?? {}),
        });
        await orderRef.update({ status: "failed", error: "no checkout_url in response" });
        throw new https_1.HttpsError("internal", "Could not start checkout. Try again.");
    }
    await orderRef.update({ checkoutId: session.checkout_id ?? null });
    return { checkoutUrl: session.checkout_url };
}
exports.createPremiumCheckout = (0, https_1.onCall)({ secrets: [bachsApiKey] }, async (request) => {
    try {
        return await createCheckoutHandler(request);
    }
    catch (err) {
        if (err instanceof https_1.HttpsError)
            throw err;
        const e = err;
        firebase_functions_1.logger.error("createPremiumCheckout: unexpected error", { message: String(e?.message ?? err), stack: e?.stack });
        // TEMPORARY while debugging: show the real message. Change to a generic text once checkout works.
        throw new https_1.HttpsError("internal", `Checkout error: ${e?.message ?? "unknown"}`);
    }
});
//# sourceMappingURL=premium.js.map