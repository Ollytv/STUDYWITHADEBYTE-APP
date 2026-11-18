import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { MESSAGING_CALLABLE_OPTIONS } from './messagingConfig';
import { requirePremium } from './entitlement';

const MAX_REQUESTS_PER_MINUTE = 10;

function connectionId(firstUid: string, secondUid: string): string {
  const [first, second] = [firstUid, secondUid].sort();
  return `pair_${first.length}_${first}_${second.length}_${second}`;
}

export const sendConnectionRequest = onCall(MESSAGING_CALLABLE_OPTIONS, async (request) => {
  const senderUid = request.auth?.uid;
  if (!senderUid) throw new HttpsError('unauthenticated', 'Sign in to connect with students.');
  if (request.auth?.token.email_verified !== true) {
    throw new HttpsError('permission-denied', 'Verify your email before sending requests.');
  }

  // Premium: starting new chats. Replying in existing chats stays free.
  await requirePremium(senderUid, 'Starting new chats');

  const recipientUid = request.data?.recipientUid;
  if (typeof recipientUid !== 'string' || recipientUid.length < 10 || recipientUid === senderUid) {
    throw new HttpsError('invalid-argument', 'Choose a valid student profile.');
  }

  const db = getFirestore();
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
    if (!profile.exists) throw new HttpsError('not-found', 'Student profile not found.');
    if (ownBlock.exists || otherBlock.exists) throw new HttpsError('permission-denied', 'This connection is unavailable.');
    if (existing.exists && ['pending', 'accepted'].includes(existing.data()?.status)) {
      throw new HttpsError('already-exists', 'A request already exists or you are already connected.');
    }

    const previousWindow = rate.data()?.windowStart;
    const previousCount = previousWindow === windowStart ? Number(rate.data()?.count ?? 0) : 0;
    if (previousCount >= MAX_REQUESTS_PER_MINUTE) {
      throw new HttpsError('resource-exhausted', 'Too many requests. Try again in a minute.');
    }

    transaction.set(requestRef, {
      memberUids: [senderUid, recipientUid].sort(),
      requestedBy: senderUid,
      status: 'pending',
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    transaction.set(rateRef, { windowStart, count: previousCount + 1 });
  });

  return { success: true };
});