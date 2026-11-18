"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendConnectionRequest = void 0;
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const messagingConfig_1 = require("./messagingConfig");
const entitlement_1 = require("./entitlement");
const MAX_REQUESTS_PER_MINUTE = 10;
function connectionId(firstUid, secondUid) {
    const [first, second] = [firstUid, secondUid].sort();
    return `pair_${first.length}_${first}_${second.length}_${second}`;
}
exports.sendConnectionRequest = (0, https_1.onCall)(messagingConfig_1.MESSAGING_CALLABLE_OPTIONS, async (request) => {
    const senderUid = request.auth?.uid;
    if (!senderUid)
        throw new https_1.HttpsError('unauthenticated', 'Sign in to connect with students.');
    if (request.auth?.token.email_verified !== true) {
        throw new https_1.HttpsError('permission-denied', 'Verify your email before sending requests.');
    }
    // Premium: starting new chats. Replying in existing chats stays free.
    await (0, entitlement_1.requirePremium)(senderUid, 'Starting new chats');
    const recipientUid = request.data?.recipientUid;
    if (typeof recipientUid !== 'string' || recipientUid.length < 10 || recipientUid === senderUid) {
        throw new https_1.HttpsError('invalid-argument', 'Choose a valid student profile.');
    }
    const db = (0, firestore_1.getFirestore)();
    const id = connectionId(senderUid, recipientUid);
    const requestRef = db.collection('connections').doc(id);
    const profileRef = db.collection('publicProfiles').doc(recipientUid);
    const ownBlockRef = db.collection('blocks').doc(senderUid).collection('users').doc(recipientUid);
    const otherBlockRef = db.collection('blocks').doc(recipientUid).collection('users').doc(senderUid);
    const rateRef = db.collection('users').doc(senderUid).collection('chatRateLimits').doc('connections');
    const windowStart = Math.floor(Date.now() / 60_000);
    await db.runTransaction(async (transaction) => {
        const [profile, existing, ownBlock, otherBlock, rate] = await Promise.all([
            transaction.get(profileRef),
            transaction.get(requestRef),
            transaction.get(ownBlockRef),
            transaction.get(otherBlockRef),
            transaction.get(rateRef),
        ]);
        if (!profile.exists)
            throw new https_1.HttpsError('not-found', 'Student profile not found.');
        if (ownBlock.exists || otherBlock.exists)
            throw new https_1.HttpsError('permission-denied', 'This connection is unavailable.');
        if (existing.exists && ['pending', 'accepted'].includes(existing.data()?.status)) {
            throw new https_1.HttpsError('already-exists', 'A request already exists or you are already connected.');
        }
        const previousWindow = rate.data()?.windowStart;
        const previousCount = previousWindow === windowStart ? Number(rate.data()?.count ?? 0) : 0;
        if (previousCount >= MAX_REQUESTS_PER_MINUTE) {
            throw new https_1.HttpsError('resource-exhausted', 'Too many requests. Try again in a minute.');
        }
        transaction.set(requestRef, {
            memberUids: [senderUid, recipientUid].sort(),
            requestedBy: senderUid,
            status: 'pending',
            createdAt: firestore_1.FieldValue.serverTimestamp(),
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        });
        transaction.set(rateRef, { windowStart, count: previousCount + 1 });
    });
    return { success: true };
});
//# sourceMappingURL=sendConnectionRequest.js.map