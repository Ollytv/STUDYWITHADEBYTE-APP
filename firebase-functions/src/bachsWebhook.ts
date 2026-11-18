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
import { createHmac, timingSafeEqual } from "node:crypto";
import { getApps, initializeApp } from "firebase-admin/app";
import { Timestamp, getFirestore } from "firebase-admin/firestore";
import { logger } from "firebase-functions";
import { defineSecret } from "firebase-functions/params";
import { onRequest } from "firebase-functions/v2/https";
import { getMessaging } from "firebase-admin/messaging";

if (!getApps().length) initializeApp();
const db = getFirestore();

// ===================== BACHS WEBHOOK SECRET =====================
// The whsec_... value lives in Google Secret Manager under this name.
// Set it with: firebase functions:secrets:set BACHS_WEBHOOK_SECRET
// It is NOT stored in this file or in the repo.
// ================================================================
const bachsSecret = defineSecret("BACHS_WEBHOOK_SECRET");

/** Days of premium granted per successful payment (one month). The 7-day free trial is granted separately, not here. */
const PASS_DAYS = 30;
/** Reject webhooks whose timestamp is older/newer than this (replay protection). */
const TOLERANCE_SECONDS = 300;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Header format: "t=1760000000,v1=abc...,v1=def..." (one v1 per valid secret). */
function verifySignature(header: string | undefined, rawBody: string, secret: string): boolean {
  if (!header) return false;

  const parts = header.split(",").map((p) => p.trim().split("="));
  const timestamp = Number(parts.find(([k]) => k === "t")?.[1]);
  if (!timestamp || Math.abs(Date.now() / 1000 - timestamp) > TOLERANCE_SECONDS) return false;

  const expected = Buffer.from(
    createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex"),
  );

  return parts
    .filter(([k]) => k === "v1")
    .some(([, sig]) => {
      const received = Buffer.from(sig ?? "");
      return received.length === expected.length && timingSafeEqual(received, expected);
    });
}

/**
 * Finds which user a payment belongs to.
 * 1) by `reference` = our orders/{id} (set by createPremiumCheckout), then
 * 2) by metadata.user_id, which works even if the order document was deleted.
 * TODO(confirm payload): open Bachs dashboard -> Developer portal -> a
 * collection.succeeded event and confirm where `reference` and `metadata` appear.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function resolveUserId(event: any): Promise<{ userId: string; orderId: string | null } | null> {
  const ref = event?.data?.reference ?? event?.data?.checkout?.reference;
  if (typeof ref === "string" && ref.length > 0) {
    const order = await db.doc(`orders/${ref}`).get();
    const uid = order.exists ? order.get("uid") : null;
    if (typeof uid === "string" && uid.length > 0) return { userId: uid, orderId: ref };
  }
  const id = event?.data?.metadata?.user_id ?? event?.data?.checkout?.metadata?.user_id;
  const orderFromMeta = event?.data?.metadata?.order_id ?? event?.data?.checkout?.metadata?.order_id;
  return typeof id === "string" && id.length > 0
    ? { userId: id, orderId: typeof orderFromMeta === "string" && orderFromMeta ? orderFromMeta : null }
    : null;
}

/**
 * Atomically: skip already-processed events, extend premiumUntil by PASS_DAYS
 * (stacking on any remaining time), and record the event id.
 */
async function grantPass(eventId: string, userId: string): Promise<"granted" | "duplicate"> {
  const eventRef = db.doc(`webhookEvents/${eventId}`);
  const entitlementRef = db.doc(`entitlements/${userId}`);

  return db.runTransaction(async (tx) => {
    const [eventSnap, entSnap] = await Promise.all([tx.get(eventRef), tx.get(entitlementRef)]);
    if (eventSnap.exists) return "duplicate";

    const now = Date.now();
    const current = entSnap.exists ? (entSnap.get("premiumUntil") as Timestamp | undefined) : undefined;
    const base = current ? Math.max(now, current.toMillis()) : now;
    const until = Timestamp.fromMillis(base + PASS_DAYS * DAY_MS);

    tx.set(
      entitlementRef,
      { premiumUntil: until, updatedAt: Timestamp.now(), source: "bachs" },
      { merge: true },
    );
    tx.set(eventRef, { userId, processedAt: Timestamp.now() });
    return "granted";
  });
}

/**
 * Inbox entry + push for a successful grant. Deterministic doc id makes retries
 * idempotent. Failures are logged and swallowed: a notification problem must
 * never turn a successful grant into a 5xx.
 */
async function notifyPremiumGranted(userId: string, eventId: string): Promise<void> {
  try {
    const ent = await db.doc(`entitlements/${userId}`).get();
    const until = ent.get("premiumUntil") as Timestamp | undefined;
    const date = until
      ? until.toDate().toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" })
      : "";
    const title = "Premium activated";
    const body = date ? `Payment confirmed. Premium is active until ${date}.` : "Payment confirmed. Premium is active.";
    const notificationId = `premium-${eventId}`;

    await db.doc(`users/${userId}/notifications/${notificationId}`).set({
      title,
      body,
      type: "premium",
      deepLink: "/app/premium",
      read: false,
      createdAt: Timestamp.now(),
    });

    const devices = await db.collection(`users/${userId}/devices`).get();
    const tokens = devices.docs
      .map((d) => d.get("token"))
      .filter((t): t is string => typeof t === "string" && t.length > 0);
    if (tokens.length) {
      await getMessaging().sendEachForMulticast({
        tokens,
        data: { notificationId, title, body, deepLink: "/app/premium", type: "premium" },
      });
    }
  } catch (err) {
    logger.warn("bachsWebhook: notification failed (access was still granted)", { userId, eventId, err: String(err) });
  }
}

export const bachsWebhook = onRequest(
  { region: "europe-west2", secrets: [bachsSecret], cors: false, maxInstances: 5 },
  async (req, res) => {
    if (req.method !== "POST") {
      res.status(405).send("Method not allowed");
      return;
    }

    // Verify against the RAW body, before any JSON parsing.
    const rawBody = req.rawBody.toString("utf8");
    const signature = req.header("x-bachs-signature-v2");
    if (!verifySignature(signature, rawBody, bachsSecret.value())) {
      logger.warn("bachsWebhook: invalid signature");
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
          logger.error("bachsWebhook: collection.succeeded could not be matched to a user", {
            eventId: event.id,
            dataKeys: Object.keys(event?.data ?? {}),
          });
          res.status(200).send("OK");
          return;
        }

        const result = await grantPass(event.id, resolved.userId);

        // Bookkeeping only. It must never turn a successful grant into a 5xx,
        // so a missing or deleted order cannot cause retries or errors.
        // Only the first delivery marks the order paid, so a retry cannot overwrite paidAt.
        if (resolved.orderId && result === "granted") {
          try {
            await db.doc(`orders/${resolved.orderId}`).set(
              { uid: resolved.userId, status: "paid", paidAt: Timestamp.now() },
              { merge: true },
            );
          } catch (orderErr) {
            logger.warn("bachsWebhook: could not update order (access was still granted)", {
              orderId: resolved.orderId,
              err: String(orderErr),
            });
          }
        }

        if (result === "granted") await notifyPremiumGranted(resolved.userId, event.id);

        logger.info("bachsWebhook: processed", { eventId: event.id, userId: resolved.userId, result });
      } else {
        // Shows the exact event names Bachs sends, so none is silently missed.
        logger.info("bachsWebhook: ignored event type", { type: event.type, eventId: event.id });
      }

      res.status(200).send("OK");
    } catch (err) {
      // 5xx makes Bachs retry the delivery.
      logger.error("bachsWebhook: processing failed", err);
      res.status(500).send("Error");
    }
  },
);
