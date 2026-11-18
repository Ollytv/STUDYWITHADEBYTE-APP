import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { MESSAGING_CALLABLE_OPTIONS } from './messagingConfig';

function connectionId(firstUid: string, secondUid: string): string {
  const [first, second] = [firstUid, secondUid].sort();
  return `pair_${first.length}_${first}_${second.length}_${second}`;
}

function directId(firstUid: string, secondUid: string): string {
  return `direct_${connectionId(firstUid, secondUid).slice('pair_'.length)}`;
}

export const ensureDirectConversation = onCall(MESSAGING_CALLABLE_OPTIONS, async (request) => {
  const uid = request.auth?.uid;
  if (!uid) throw new HttpsError('unauthenticated', 'Sign in to open a conversation.');
  if (request.auth?.token.email_verified !== true) {
    throw new HttpsError('permission-denied', 'Verify your email before messaging.');
  }

  const otherUid = request.data?.otherUid;
  if (typeof otherUid !== 'string' || otherUid.length < 10 || otherUid === uid) {
    throw new HttpsError('invalid-argument', 'Choose a valid student.');
  }

  const db = getFirestore();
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
    if (!profile.exists) throw new HttpsError('not-found', 'Student profile not found.');
    if (!connection.exists || connection.data()?.status !== 'accepted') {
      throw new HttpsError('permission-denied', 'An accepted connection is required.');
    }
    if (ownBlock.exists || otherBlock.exists) throw new HttpsError('permission-denied', 'This connection is unavailable.');
    if (conversation.exists) return;

    transaction.create(conversationRef, {
      type: 'direct',
      title: '',
      createdBy: uid,
      memberUids: [uid, otherUid].sort(),
      connectionId: pair,
      lastMessageText: '',
      lastMessageAt: FieldValue.serverTimestamp(),
      lastMessageSenderId: '',
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
  });

  return { conversationId: conversationRef.id };
});