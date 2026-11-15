"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.bachsWebhook = void 0;
/**
 * functions/src/bachsWebhook.ts
 *
 * Bachs webhook -> extends premium by one month (30 days) in Firestore.
 *
 * Install:
 *   1. Save as functions/src/bachsWebhook.ts
 *   2. In functions/src/index.ts add:
 *        export { bachsWebhook } from "./bachsWebhook";
 *   3. Store the signing secret (hidden prompt, never in code):
 *        firebase functions:secrets:set BACHS_WEBHOOK_SECRET
 *   4. Deploy:
 *        firebase deploy --only functions:bachsWebhook
 *   5. In the Bachs dashboard, register the deployed function URL as the
 *      webhook endpoint for `collection.succeeded`.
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
// ===================== BACHS WEBHOOK SECRET =====================
// The whsec_... value lives in Google Secret Manager under this name.
// Set it with: firebase functions:secrets:set BACHS_WEBHOOK_SECRET
// It is NOT stored in this file or in the repo.
// ================================================================
const bachsSecret = (0, params_1.defineSecret)("BACHS_WEBHOOK_SECRET");
/** Days of premium granted per successful payment (one month). The 7-day free trial is granted separately, not here. */
const PASS_DAYS = 30;
/** Reject webhooks whose timestamp is older/newer than this (replay protection). */
const TOLERANCE_SECONDS = 300;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Header format: "t=1760000000,v1=abc...,v1=def..." (one v1 per valid secret). */
function verifySignature(header, rawBody, secret) {
    if (!header)
        return false;
    const parts = header.split(",").map((p) => p.trim().split("="));
    const timestamp = Number(parts.find(([k]) => k === "t")?.[1]);
    if (!timestamp || Math.abs(Date.now() / 1000 - timestamp) > TOLERANCE_SECONDS)
        return false;
    const expected = Buffer.from((0, node_crypto_1.createHmac)("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex"));
    return parts
        .filter(([k]) => k === "v1")
        .some(([, sig]) => {
        const received = Buffer.from(sig ?? "");
        return received.length === expected.length && (0, node_crypto_1.timingSafeEqual)(received, expected);
    });
}
/**
 * TODO(confirm payload): open Bachs dashboard -> Developer portal -> a
 * collection.succeeded event and confirm where `reference` and `metadata`
 * appear. Adjust the paths below if needed.
 * createPremiumCheckout sends reference = our orders/{id} and metadata.user_id.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function resolveUserId(event) {
    const ref = event?.data?.reference ?? event?.data?.checkout?.reference;
    if (typeof ref === "string" && ref.length > 0) {
        const order = await db.doc(`orders/${ref}`).get();
        const uid = order.exists ? order.get("uid") : null;
        if (typeof uid === "string" && uid.length > 0)
            return { userId: uid, orderId: ref };
    }
    const id = event?.data?.metadata?.user_id ?? event?.data?.checkout?.metadata?.user_id;
    return typeof id === "string" && id.length > 0 ? { userId: id, orderId: null } : null;
}
/**
 * Atomically: skip already-processed events, extend premiumUntil by PASS_DAYS
 * (stacking on any remaining time), and record the event id.
 */
async function grantPass(eventId, userId) {
    const eventRef = db.doc(`webhookEvents/${eventId}`);
    const entitlementRef = db.doc(`entitlements/${userId}`);
    return db.runTransaction(async (tx) => {
        const [eventSnap, entSnap] = await Promise.all([tx.get(eventRef), tx.get(entitlementRef)]);
        if (eventSnap.exists)
            return "duplicate";
        const now = Date.now();
        const current = entSnap.exists ? entSnap.get("premiumUntil") : undefined;
        const base = current ? Math.max(now, current.toMillis()) : now;
        const until = firestore_1.Timestamp.fromMillis(base + PASS_DAYS * DAY_MS);
        tx.set(entitlementRef, { premiumUntil: until, updatedAt: firestore_1.Timestamp.now(), source: "bachs" }, { merge: true });
        tx.set(eventRef, { userId, processedAt: firestore_1.Timestamp.now() });
        return "granted";
    });
}
exports.bachsWebhook = (0, https_1.onRequest)({ secrets: [bachsSecret], cors: false, maxInstances: 5 }, async (req, res) => {
    if (req.method !== "POST") {
        res.status(405).send("Method not allowed");
        return;
    }
    // Verify against the RAW body, before any JSON parsing.
    const rawBody = req.rawBody.toString("utf8");
    const signature = req.header("x-bachs-signature-v2");
    if (!verifySignature(signature, rawBody, bachsSecret.value())) {
        res.status(400).send("Invalid signature");
        return;
    }
    try {
        const event = JSON.parse(rawBody);
        // TODO(confirm payload): if you sell more than one Bachs product, check the
        // product id here so only the premium pass grants access.
        if (event.type === "collection.succeeded") {
            const resolved = await resolveUserId(event);
            if (!resolved) {
                // Retrying cannot fix this, so acknowledge but alert loudly.
                firebase_functions_1.logger.error("bachsWebhook: collection.succeeded could not be matched to a user", { eventId: event.id });
                res.status(200).send("OK");
                return;
            }
            const result = await grantPass(event.id, resolved.userId);
            if (resolved.orderId) {
                await db.doc(`orders/${resolved.orderId}`).update({ status: "paid", paidAt: firestore_1.Timestamp.now() });
            }
            firebase_functions_1.logger.info("bachsWebhook: processed", { eventId: event.id, userId: resolved.userId, result });
        }
        res.status(200).send("OK");
    }
    catch (err) {
        // 5xx makes Bachs retry the delivery.
        firebase_functions_1.logger.error("bachsWebhook: processing failed", err);
        res.status(500).send("Error");
    }
});
//# sourceMappingURL=bachsWebhook.js.map