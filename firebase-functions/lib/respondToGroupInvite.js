"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.respondToGroupInvite = void 0;
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const messagingConfig_1 = require("./messagingConfig");
const MAX_GROUP_MEMBERS = 12;
exports.respondToGroupInvite = (0, https_1.onCall)(messagingConfig_1.MESSAGING_CALLABLE_OPTIONS, async (request) => {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Sign in to respond to invitations.');
    if (request.auth?.token.email_verified !== true) {
        throw new https_1.HttpsError('permission-denied', 'Verify your email before joining groups.');
    }
    const inviteId = request.data?.inviteId;
    const accept = request.data?.accept;
    if (typeof inviteId !== 'string' || typeof accept !== 'boolean') {
        throw new https_1.HttpsError('invalid-argument', 'An invitation and response are required.');
    }
    const db = (0, firestore_1.getFirestore)();
    const inviteRef = db.collection('groupInvites').doc(inviteId);
    await db.runTransaction(async (transaction) => {
        const inviteSnapshot = await transaction.get(inviteRef);
        if (!inviteSnapshot.exists
            || inviteSnapshot.data()?.recipientId !== uid
            || inviteSnapshot.data()?.status !== 'pending') {
            throw new https_1.HttpsError('not-found', 'This invitation is no longer available.');
        }
        const invite = inviteSnapshot.data();
        const conversationRef = db.collection('conversations').doc(invite.conversationId);
        const conversationSnapshot = await transaction.get(conversationRef);
        if (!conversationSnapshot.exists || conversationSnapshot.data()?.type !== 'group') {
            throw new https_1.HttpsError('not-found', 'This study group no longer exists.');
        }
        const conversation = conversationSnapshot.data();
        const memberUids = Array.isArray(conversation.memberUids) ? conversation.memberUids : [];
        if (accept) {
            if (memberUids.includes(uid))
                throw new https_1.HttpsError('already-exists', 'You are already in this group.');
            if (memberUids.length >= MAX_GROUP_MEMBERS)
                throw new https_1.HttpsError('resource-exhausted', 'This group is full.');
            const [ownBlock, otherBlock] = await Promise.all([
                transaction.get(db.collection('blocks').doc(uid).collection('users').doc(invite.senderId)),
                transaction.get(db.collection('blocks').doc(invite.senderId).collection('users').doc(uid)),
            ]);
            if (ownBlock.exists || otherBlock.exists)
                throw new https_1.HttpsError('permission-denied', 'This invitation is unavailable.');
            transaction.update(conversationRef, {
                memberUids: firestore_1.FieldValue.arrayUnion(uid),
                updatedAt: firestore_1.FieldValue.serverTimestamp(),
            });
        }
        transaction.update(inviteRef, {
            status: accept ? 'accepted' : 'rejected',
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        });
    });
    return { success: true };
});
//# sourceMappingURL=respondToGroupInvite.js.map