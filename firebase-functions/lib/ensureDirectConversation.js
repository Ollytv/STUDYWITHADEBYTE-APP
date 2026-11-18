"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ensureDirectConversation = void 0;
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const messagingConfig_1 = require("./messagingConfig");
function connectionId(firstUid, secondUid) {
    const [first, second] = [firstUid, secondUid].sort();
    return `pair_${first.length}_${first}_${second.length}_${second}`;
}
function directId(firstUid, secondUid) {
    return `direct_${connectionId(firstUid, secondUid).slice('pair_'.length)}`;
}
exports.ensureDirectConversation = (0, https_1.onCall)(messagingConfig_1.MESSAGING_CALLABLE_OPTIONS, async (request) => {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Sign in to open a conversation.');
    if (request.auth?.token.email_verified !== true) {
        throw new https_1.HttpsError('permission-denied', 'Verify your email before messaging.');
    }
    const otherUid = request.data?.otherUid;
    if (typeof otherUid !== 'string' || otherUid.length < 10 || otherUid === uid) {
        throw new https_1.HttpsError('invalid-argument', 'Choose a valid student.');
    }
    const db = (0, firestore_1.getFirestore)();
    const pair = connectionId(uid, otherUid);
    const conversationRef = db.collection('conversations').doc(directId(uid, otherUid));
    await db.runTransaction(async (transaction) => {
        const [connection, profile, ownBlock, otherBlock, conversation] = await Promise.all([
            transaction.get(db.collection('connections').doc(pair)),
            transaction.get(db.collection('publicProfiles').doc(otherUid)),
            transaction.get(db.collection('blocks').doc(uid).collection('users').doc(otherUid)),
            transaction.get(db.collection('blocks').doc(otherUid).collection('users').doc(uid)),
            transaction.get(conversationRef),
        ]);
        if (!profile.exists)
            throw new https_1.HttpsError('not-found', 'Student profile not found.');
        if (!connection.exists || connection.data()?.status !== 'accepted') {
            throw new https_1.HttpsError('permission-denied', 'An accepted connection is required.');
        }
        if (ownBlock.exists || otherBlock.exists)
            throw new https_1.HttpsError('permission-denied', 'This connection is unavailable.');
        if (conversation.exists)
            return;
        transaction.create(conversationRef, {
            type: 'direct',
            title: '',
            createdBy: uid,
            memberUids: [uid, otherUid].sort(),
            connectionId: pair,
            lastMessageText: '',
            lastMessageAt: firestore_1.FieldValue.serverTimestamp(),
            lastMessageSenderId: '',
            createdAt: firestore_1.FieldValue.serverTimestamp(),
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        });
    });
    return { conversationId: conversationRef.id };
});
//# sourceMappingURL=ensureDirectConversation.js.map