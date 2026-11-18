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
const entitlement_1 = require("./entitlement");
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
// Runs next to the Firestore database (europe-west2): faster for students, no cross-ocean reads.
const REGION = "europe-west2";
const PRICE_NGN = 999; // one month; recorded on each order so the admin revenue view can sum it
const CHECKOUT_LIMIT = 5; // new checkouts allowed per window, per student
const CHECKOUT_WINDOW_MS = 10 * 60 * 1000;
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
exports.startTrial = (0, https_1.onCall)({ region: REGION }, async (request) => {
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
/** Simple per-student limiter so the checkout endpoint cannot be spammed (needs no index). */
async function enforceCheckoutRateLimit(uid) {
    const ref = db.doc(`checkoutRateLimits/${uid}`);
    await db.runTransaction(async (tx) => {
        const snap = await tx.get(ref);
        const now = Date.now();
        const start = snap.get("windowStart")?.toMillis() ?? 0;
        const count = Number(snap.get("count") ?? 0);
        if (now - start > CHECKOUT_WINDOW_MS) {
            tx.set(ref, { windowStart: firestore_1.Timestamp.fromMillis(now), count: 1 });
            return;
        }
        if (count >= CHECKOUT_LIMIT) {
            throw new https_1.HttpsError("resource-exhausted", "Too many checkout attempts. Please wait a few minutes and try again.");
        }
        tx.update(ref, { count: count + 1 });
    });
}
/** Creates a hosted Bachs checkout for the user's own account and returns its URL. */
async function createCheckoutHandler(request) {
    const { uid, email, name } = requireVerifiedUser(request.auth);
    // Admin switch: payments can be turned off from the admin dashboard.
    const billing = await (0, entitlement_1.getBillingConfig)();
    if (!billing.paymentsEnabled) {
        throw new https_1.HttpsError("failed-precondition", "Payments are temporarily unavailable. Please try again later.");
    }
    await enforceCheckoutRateLimit(uid);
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
        amount: PRICE_NGN,
        currency: "NGN",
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
                success_url: `${SITE}/app/premium?checkout=success`, // display only; access is granted by the webhook
                cancel_url: `${SITE}/app/premium?checkout=cancelled`,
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
    // Diagnostics for "checkout expired": record what Bachs says about this session
    // (id, status, any created/expiry fields) but never the checkout URL itself.
    const interesting = {};
    for (const [k, v] of Object.entries(session)) {
        if (k === "checkout_url" || k === "url")
            continue;
        if (/id|status|expir|created|valid|ttl|mode|currency|amount/i.test(k) && (typeof v === "string" || typeof v === "number" || typeof v === "boolean")) {
            interesting[k] = v;
        }
    }
    firebase_functions_1.logger.info("createPremiumCheckout: session created", { orderId, keys: Object.keys(session), ...interesting, serverTime: new Date().toISOString() });
    await orderRef.update({ checkoutId: session.checkout_id ?? null, bachsSession: interesting });
    return { checkoutUrl: session.checkout_url };
}
exports.createPremiumCheckout = (0, https_1.onCall)({ region: REGION, secrets: [bachsApiKey] }, async (request) => {
    try {
        return await createCheckoutHandler(request);
    }
    catch (err) {
        if (err instanceof https_1.HttpsError)
            throw err;
        const e = err;
        firebase_functions_1.logger.error("createPremiumCheckout: unexpected error", { message: String(e?.message ?? err), stack: e?.stack });
        // The real reason stays in the server log; students only get a generic message.
        throw new https_1.HttpsError("internal", "Could not start checkout. Try again.");
    }
});
//# sourceMappingURL=premium.js.map