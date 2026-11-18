"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.inviteToStudyGroup = exports.createStudyGroup = void 0;
const firestore_1 = require("firebase-admin/firestore");
const https_1 = require("firebase-functions/v2/https");
const messagingConfig_1 = require("./messagingConfig");
const entitlement_1 = require("./entitlement");
const MAX_GROUP_MEMBERS = 12;
const MAX_GROUPS_PER_DAY = 10;
const MAX_INVITES_PER_MINUTE = 15;
function connectionId(firstUid, secondUid) {
    const [first, second] = [firstUid, secondUid].sort();
    return `pair_${first.length}_${first}_${second.length}_${second}`;
}
function requireVerifiedUid(request) {
    const uid = request.auth?.uid;
    if (!uid)
        throw new https_1.HttpsError('unauthenticated', 'Sign in to use study groups.');
    if (request.auth?.token.email_verified !== true) {
        throw new https_1.HttpsError('permission-denied', 'Verify your email before using study groups.');
    }
    return uid;
}
exports.createStudyGroup = (0, https_1.onCall)(messagingConfig_1.MESSAGING_CALLABLE_OPTIONS, async (request) => {
    const uid = requireVerifiedUid(request);
    await (0, entitlement_1.requirePremium)(uid, 'Creating study groups');
    const name = typeof request.data?.name === 'string' ? request.data.name.trim() : '';
    if (!name || name.length > 60)
        throw new https_1.HttpsError('invalid-argument', 'Group names must be 1-60 characters.');
    const db = (0, firestore_1.getFirestore)();
    const rateRef = db.collection('users').doc(uid).collection('chatRateLimits').doc('groups');
    const conversationRef = db.collection('conversations').doc();
    const dayWindow = Math.floor(Date.now() / 86_400_000);
    await db.runTransaction(async (transaction) => {
        const rate = await transaction.get(rateRef);
        const previousWindow = rate.data()?.windowStart;
        const count = previousWindow === dayWindow ? Number(rate.data()?.count ?? 0) : 0;
        if (count >= MAX_GROUPS_PER_DAY) {
            throw new https_1.HttpsError('resource-exhausted', 'You have reached today’s study group limit.');
        }
        const timestamp = firestore_1.FieldValue.serverTimestamp();
        transaction.create(conversationRef, {
            type: 'group',
            title: name,
            createdBy: uid,
            memberUids: [uid],
            lastMessageText: '',
            lastMessageAt: timestamp,
            lastMessageSenderId: '',
            createdAt: timestamp,
            updatedAt: timestamp,
        });
        transaction.set(rateRef, { windowStart: dayWindow, count: count + 1 });
    });
    return { conversationId: conversationRef.id };
});
exports.inviteToStudyGroup = (0, https_1.onCall)(messagingConfig_1.MESSAGING_CALLABLE_OPTIONS, async (request) => {
    const uid = requireVerifiedUid(request);
    await (0, entitlement_1.requirePremium)(uid, 'Inviting classmates to study groups');
    const conversationId = request.data?.conversationId;
    const recipientUid = request.data?.recipientUid;
    if (typeof conversationId !== 'string' || typeof recipientUid !== 'string' || !recipientUid || recipientUid === uid) {
        throw new https_1.HttpsError('invalid-argument', 'Choose a valid group and student.');
    }
    const db = (0, firestore_1.getFirestore)();
    const conversationRef = db.collection('conversations').doc(conversationId);
    const inviteRef = db.collection('groupInvites').doc(`${conversationId}_${recipientUid}`);
    const connectionRef = db.collection('connections').doc(connectionId(uid, recipientUid));
    const senderBlockRef = db.collection('blocks').doc(uid).collection('users').doc(recipientUid);
    const recipientBlockRef = db.collection('blocks').doc(recipientUid).collection('users').doc(uid);
    const rateRef = db.collection('users').doc(uid).collection('chatRateLimits').doc('groupInvites');
    const windowStart = Math.floor(Date.now() / 60_000);
    await db.runTransaction(async (transaction) => {
        const [conversation, connection, senderBlock, recipientBlock, existingInvite, rate] = await Promise.all([
            transaction.get(conversationRef),
            transaction.get(connectionRef),
            transaction.get(senderBlockRef),
            transaction.get(recipientBlockRef),
            transaction.get(inviteRef),
            transaction.get(rateRef),
        ]);
        if (!conversation.exists || conversation.data()?.type !== 'group')
            throw new https_1.HttpsError('not-found', 'Study group not found.');
        const group = conversation.data();
        const members = Array.isArray(group.memberUids) ? group.memberUids : [];
        if (group.createdBy !== uid || !members.includes(uid))
            throw new https_1.HttpsError('permission-denied', 'Only the group creator can invite students.');
        if (members.includes(recipientUid))
            throw new https_1.HttpsError('already-exists', 'This student is already in the group.');
        if (members.length >= MAX_GROUP_MEMBERS)
            throw new https_1.HttpsError('resource-exhausted', 'This study group is full.');
        if (!connection.exists || connection.data()?.status !== 'accepted')
            throw new https_1.HttpsError('failed-precondition', 'Connect with this student before inviting them.');
        if (senderBlock.exists || recipientBlock.exists)
            throw new https_1.HttpsError('permission-denied', 'This invitation is unavailable.');
        if (existingInvite.exists && ['pending', 'accepted'].includes(existingInvite.data()?.status)) {
            throw new https_1.HttpsError('already-exists', 'An invitation already exists for this student.');
        }
        const previousWindow = rate.data()?.windowStart;
        const count = previousWindow === windowStart ? Number(rate.data()?.count ?? 0) : 0;
        if (count >= MAX_INVITES_PER_MINUTE)
            throw new https_1.HttpsError('resource-exhausted', 'Too many invitations. Try again in a minute.');
        transaction.set(inviteRef, {
            conversationId,
            conversationName: group.title,
            senderId: uid,
            recipientId: recipientUid,
            status: 'pending',
            createdAt: firestore_1.FieldValue.serverTimestamp(),
        });
        transaction.set(rateRef, { windowStart, count: count + 1 });
    });
    return { success: true };
});
//# sourceMappingURL=studyGroups.js.map