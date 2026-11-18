"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendChatMessage = void 0;
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const messagingConfig_1 = require("./messagingConfig");
const MAX_MESSAGE_LENGTH = 2000;
const MAX_MESSAGES_PER_MINUTE = 30;
// Must match connectionId() in sendConnectionRequest / ensureDirectConversation.
function sortedPairId(firstUid, secondUid) {
    const [first, second] = [firstUid, secondUid].sort();
    return `pair_${first.length}_${first}_${second.length}_${second}`;
}
exports.sendChatMessage = (0, https_1.onCall)(messagingConfig_1.MESSAGING_CALLABLE_OPTIONS, async (request) => {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Sign in to send messages.');
    if (request.auth?.token.email_verified !== true) {
        throw new https_1.HttpsError('permission-denied', 'Verify your email before sending messages.');
    }
    const conversationId = request.data?.conversationId;
    const rawText = request.data?.text;
    if (typeof conversationId !== 'string' || !conversationId || typeof rawText !== 'string') {
        throw new https_1.HttpsError('invalid-argument', 'A conversation and message are required.');
    }
    const text = rawText.trim();
    if (!text || text.length > MAX_MESSAGE_LENGTH) {
        throw new https_1.HttpsError('invalid-argument', `Messages must be 1-${MAX_MESSAGE_LENGTH} characters.`);
    }
    const db = (0, firestore_1.getFirestore)();
    const conversationRef = db.collection('conversations').doc(conversationId);
    const messageRef = conversationRef.collection('messages').doc();
    const rateRef = db.collection('users').doc(uid).collection('chatRateLimits').doc('messages');
    const nowMillis = Date.now();
    const windowStart = Math.floor(nowMillis / 60_000);
    await db.runTransaction(async (transaction) => {
        const conversationSnapshot = await transaction.get(conversationRef);
        const rateSnapshot = await transaction.get(rateRef);
        if (!conversationSnapshot.exists)
            throw new https_1.HttpsError('not-found', 'Conversation not found.');
        const conversation = conversationSnapshot.data();
        const memberUids = Array.isArray(conversation.memberUids) ? conversation.memberUids : [];
        if (!memberUids.includes(uid))
            throw new https_1.HttpsError('permission-denied', 'You are not a member of this conversation.');
        if (conversation.type === 'direct') {
            const otherUid = memberUids.find((memberUid) => memberUid !== uid);
            if (!otherUid || typeof conversation.connectionId !== 'string') {
                throw new https_1.HttpsError('failed-precondition', 'This connection is not ready for messaging.');
            }
            const connectionRef = db.collection('connections').doc(conversation.connectionId);
            const ownBlockRef = db.collection('blocks').doc(uid).collection('users').doc(otherUid);
            const otherBlockRef = db.collection('blocks').doc(otherUid).collection('users').doc(uid);
            const [connectionSnapshot, ownBlock, otherBlock] = await Promise.all([
                transaction.get(connectionRef),
                transaction.get(ownBlockRef),
                transaction.get(otherBlockRef),
            ]);
            if (!connectionSnapshot.exists || connectionSnapshot.data()?.status !== 'accepted') {
                throw new https_1.HttpsError('permission-denied', 'An accepted connection is required to message.');
            }
            if (ownBlock.exists || otherBlock.exists) {
                throw new https_1.HttpsError('permission-denied', 'Messaging is unavailable for this connection.');
            }
            if (conversation.connectionId !== sortedPairId(uid, otherUid)) {
                throw new https_1.HttpsError('failed-precondition', 'Connection details do not match this conversation.');
            }
        }
        else if (conversation.type !== 'group') {
            throw new https_1.HttpsError('failed-precondition', 'Unsupported conversation type.');
        }
        const previousWindow = rateSnapshot.data()?.windowStart;
        const previousCount = previousWindow === windowStart ? Number(rateSnapshot.data()?.count ?? 0) : 0;
        if (previousCount >= MAX_MESSAGES_PER_MINUTE) {
            throw new https_1.HttpsError('resource-exhausted', 'You are sending messages too quickly. Try again in a minute.');
        }
        transaction.set(rateRef, { windowStart, count: previousCount + 1 });
        transaction.create(messageRef, {
            senderId: uid,
            text,
            createdAt: firestore_1.FieldValue.serverTimestamp(),
        });
        transaction.update(conversationRef, {
            lastMessageText: text.slice(0, 120),
            lastMessageAt: firestore_1.FieldValue.serverTimestamp(),
            lastMessageSenderId: uid,
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        });
    });
    return { messageId: messageRef.id };
});
//# sourceMappingURL=sendChatMessage.js.map