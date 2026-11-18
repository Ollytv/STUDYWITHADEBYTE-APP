import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { MESSAGING_CALLABLE_OPTIONS } from './messagingConfig';

const MAX_GROUP_MEMBERS = 12;

export const respondToGroupInvite = onCall(MESSAGING_CALLABLE_OPTIONS, async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in to respond to invitations.');
  if (request.auth?.token.email_verified !== true) {
    throw new HttpsError('permission-denied', 'Verify your email before joining groups.');
  }

  const inviteId = request.data?.inviteId;
  const accept = request.data?.accept;
  if (typeof inviteId !== 'string' || typeof accept !== 'boolean') {
    throw new HttpsError('invalid-argument', 'An invitation and response are required.');
  }

  const db = getFirestore();
  const inviteRef = db.collection('groupInvites').doc(inviteId);

  await db.runTransaction(async (transaction) => {
    const inviteSnapshot = await transaction.get(inviteRef);
    if (!inviteSnapshot.exists
        || inviteSnapshot.data()?.recipientId !== uid
        || inviteSnapshot.data()?.status !== 'pending') {
      throw new HttpsError('not-found', 'This invitation is no longer available.');
    }
    const invite = inviteSnapshot.data()!;
    const conversationRef = db.collection('conversations').doc(invite.conversationId);
    const conversationSnapshot = await transaction.get(conversationRef);
    if (!conversationSnapshot.exists || conversationSnapshot.data()?.type !== 'group') {
      throw new HttpsError('not-found', 'This study group no longer exists.');
    }

    const conversation = conversationSnapshot.data()!;
    const memberUids = Array.isArray(conversation.memberUids) ? conversation.memberUids as string[] : [];
    if (accept) {
      if (memberUids.includes(uid)) throw new HttpsError('already-exists', 'You are already in this group.');
      if (memberUids.length >= MAX_GROUP_MEMBERS) throw new HttpsError('resource-exhausted', 'This group is full.');
      const [ownBlock, otherBlock] = await Promise.all([
        transaction.get(db.collection('blocks').doc(uid).collection('users').doc(invite.senderId)),
        transaction.get(db.collection('blocks').doc(invite.senderId).collection('users').doc(uid)),
      ]);
      if (ownBlock.exists || otherBlock.exists) throw new HttpsError('permission-denied', 'This invitation is unavailable.');
      transaction.update(conversationRef, {
        memberUids: FieldValue.arrayUnion(uid),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    transaction.update(inviteRef, {
      status: accept ? 'accepted' : 'rejected',
      updatedAt: FieldValue.serverTimestamp(),
    });
  });

  return { success: true };
});