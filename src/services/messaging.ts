import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  documentId,
  endAt,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAt,
  Timestamp,
  updateDoc,
  where,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { deleteObject, getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import app, { auth, db, storage } from './firebase';

export type ConnectionStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled';

export interface PublicStudentProfile {
  uid: string;
  username: string;
  displayName: string;
  biography: string;
  institution: string;
  institutionVisible: boolean;
  avatarUrl: string;
  updatedAt?: Timestamp;
}

export interface StudentConnection {
  id: string;
  memberUids: string[];
  requestedBy: string;
  status: ConnectionStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StudentConversation {
  id: string;
  type: 'direct' | 'group';
  title: string;
  createdBy: string;
  memberUids: string[];
  lastMessageText: string;
  lastMessageAt?: Timestamp;
  lastMessageSenderId: string;
  updatedAt?: Timestamp;
}

export interface StudentMessage {
  id: string;
  senderId: string;
  text: string;
  createdAt?: Timestamp;
}

export interface GroupInvite {
  id: string;
  conversationId: string;
  conversationName: string;
  senderId: string;
  recipientId: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt?: Timestamp;
}

export const MAX_MESSAGE_LENGTH = 2000;
export const MAX_GROUP_MEMBERS = 12;
// Must match MESSAGING_CALLABLE_OPTIONS.region in firebase-functions/src/messagingConfig.ts.
const MESSAGING_REGION = 'europe-west2';
const functions = getFunctions(app, MESSAGING_REGION);
const ALLOWED_AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const sendChatMessageCallable = httpsCallable<{ conversationId: string; text: string }, { messageId: string }>(functions, 'sendChatMessage');
const sendConnectionRequestCallable = httpsCallable<{ recipientUid: string }, { success: boolean }>(functions, 'sendConnectionRequest');
const ensureDirectConversationCallable = httpsCallable<{ otherUid: string }, { conversationId: string }>(functions, 'ensureDirectConversation');
const respondToGroupInviteCallable = httpsCallable<{ inviteId: string; accept: boolean }, { success: boolean }>(functions, 'respondToGroupInvite');
const createStudyGroupCallable = httpsCallable<{ name: string }, { conversationId: string }>(functions, 'createStudyGroup');
const inviteToStudyGroupCallable = httpsCallable<{ conversationId: string; recipientUid: string }, { success: boolean }>(functions, 'inviteToStudyGroup');

/** Turns Firebase / callable errors into short messages that are safe to show students. */
export function describeMessagingError(error: unknown): string {
  const code = typeof error === 'object' && error !== null && 'code' in error ? String((error as { code?: unknown }).code) : '';
  const message = error instanceof Error ? error.message : '';
  // Server-written HttpsError messages are sentences; generic codes ("NOT_FOUND") are not.
  const specific = message.includes(' ') ? message : '';

  if (code.startsWith('functions/')) {
    switch (code) {
      case 'functions/unauthenticated': return 'Please sign in again to use Messages.';
      case 'functions/unavailable':
      case 'functions/deadline-exceeded': return 'The connection is slow or offline. Check your internet and try again.';
      case 'functions/internal': return 'Something went wrong on our side. Please try again.';
      case 'functions/not-found': return specific || 'This feature is not available right now. Please try again later.';
      default: return specific || 'Something went wrong. Please try again.';
    }
  }
  switch (code) {
    case 'permission-denied': return 'You do not have permission to do that.';
    case 'unauthenticated': return 'Please sign in again to use Messages.';
    case 'unavailable': return 'The connection is slow or offline. Check your internet and try again.';
    case 'failed-precondition':
      return message.toLowerCase().includes('index')
        ? 'Messages are still being set up. Please try again in a few minutes.'
        : 'Something went wrong. Please try again.';
    default: return message || 'Something went wrong. Please try again.';
  }
}

function currentUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in to use StudiByte Messages.');
  return uid;
}

function normaliseUsername(value: string): string {
  return value.trim().toLowerCase().replace(/^@/, '');
}

export function isValidUsername(value: string): boolean {
  return /^[a-z0-9_]{3,20}$/.test(normaliseUsername(value));
}

export function directConversationId(firstUid: string, secondUid: string): string {
  const [first, second] = [firstUid, secondUid].sort();
  return `direct_${first.length}_${first}_${second.length}_${second}`;
}

function profileFromSnapshot(snapshot: { id: string; data: () => Record<string, unknown> }): PublicStudentProfile {
  return { uid: snapshot.id, ...snapshot.data() } as PublicStudentProfile;
}

function conversationFromSnapshot(snapshot: { id: string; data: () => Record<string, unknown> }): StudentConversation {
  return { id: snapshot.id, ...snapshot.data() } as StudentConversation;
}

function messageFromSnapshot(snapshot: { id: string; data: () => Record<string, unknown> }): StudentMessage {
  return { id: snapshot.id, ...snapshot.data() } as StudentMessage;
}

export async function getMyPublicProfile(): Promise<PublicStudentProfile | null> {
  const snapshot = await getDoc(doc(db, 'publicProfiles', currentUid()));
  return snapshot.exists() ? profileFromSnapshot(snapshot) : null;
}

export async function savePublicProfile(input: Omit<PublicStudentProfile, 'uid' | 'updatedAt'>): Promise<void> {
  const uid = currentUid();
  const username = normaliseUsername(input.username);
  if (!isValidUsername(username)) {
    throw new Error('Username must be 3-20 characters using lowercase letters, numbers, or underscores.');
  }

  const profileRef = doc(db, 'publicProfiles', uid);
  const newClaimRef = doc(db, 'usernameClaims', username);
  const cleanProfile = {
    username,
    displayName: input.displayName.trim().slice(0, 60),
    biography: input.biography.trim().slice(0, 160),
    // A hidden institution is never stored in the public profile: every signed-in
    // student can read publicProfiles, so the flag alone would not hide it.
    institution: input.institutionVisible ? input.institution.trim().slice(0, 80) : '',
    institutionVisible: input.institutionVisible,
    avatarUrl: input.avatarUrl,
    updatedAt: serverTimestamp(),
  };

  if (!cleanProfile.displayName) throw new Error('Add a display name to your public profile.');

  await runTransaction(db, async (transaction) => {
    const [existingProfile, newClaim] = await Promise.all([
      transaction.get(profileRef),
      transaction.get(newClaimRef),
    ]);
    const previousUsername = existingProfile.data()?.username as string | undefined;
    if (newClaim.exists() && newClaim.data().uid !== uid) {
      throw new Error('That username is already taken.');
    }

    let oldClaimOwner: string | undefined;
    if (previousUsername && previousUsername !== username) {
      const oldClaim = await transaction.get(doc(db, 'usernameClaims', previousUsername));
      oldClaimOwner = oldClaim.data()?.uid as string | undefined;
    }

    if (!newClaim.exists()) {
      transaction.set(newClaimRef, { uid, createdAt: serverTimestamp() });
    }
    if (previousUsername && previousUsername !== username && oldClaimOwner === uid) {
      transaction.delete(doc(db, 'usernameClaims', previousUsername));
    }
    transaction.set(profileRef, { uid, ...cleanProfile }, { merge: true });
  });
}

export async function searchStudents(prefix: string): Promise<PublicStudentProfile[]> {
  const search = normaliseUsername(prefix);
  if (search.length < 2) return [];
  const profilesQuery = query(
    collection(db, 'publicProfiles'),
    orderBy('username'),
    startAt(search),
    endAt(`${search}\uf8ff`),
    limit(15),
  );
  const snapshot = await getDocs(profilesQuery);
  return snapshot.docs
    .map(profileFromSnapshot)
    .filter((profile) => profile.uid !== currentUid());
}

export async function getPublicProfiles(uids: string[]): Promise<Record<string, PublicStudentProfile>> {
  const uniqueUids = Array.from(new Set(uids)).filter(Boolean);
  const profiles: Record<string, PublicStudentProfile> = {};
  for (let offset = 0; offset < uniqueUids.length; offset += 10) {
    const batch = uniqueUids.slice(offset, offset + 10);
    const snapshot = await getDocs(query(
      collection(db, 'publicProfiles'),
      where(documentId(), 'in', batch),
      limit(10),
    ));
    snapshot.docs.forEach((item) => { profiles[item.id] = profileFromSnapshot(item); });
  }
  return profiles;
}

export async function uploadPublicAvatar(file: File): Promise<string> {
  const uid = currentUid();
  if (!ALLOWED_AVATAR_TYPES.includes(file.type)) throw new Error('Choose a JPG, PNG, or WebP image.');
  if (file.size > 5 * 1024 * 1024) throw new Error('Profile images must be 5 MB or smaller.');
  const imageRef = ref(storage, `publicProfiles/${uid}/avatar`);
  await uploadBytes(imageRef, file, { contentType: file.type, cacheControl: 'public,max-age=3600' });
  return getDownloadURL(imageRef);
}

export async function removePublicAvatar(): Promise<void> {
  const imageRef = ref(storage, `publicProfiles/${currentUid()}/avatar`);
  await deleteObject(imageRef).catch((error: { code?: string }) => {
    if (error.code !== 'storage/object-not-found') throw error;
  });
}

export function subscribeToConnections(
  callback: (connections: StudentConnection[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const uid = currentUid();
  const connectionsQuery = query(
    collection(db, 'connections'),
    where('memberUids', 'array-contains', uid),
    orderBy('updatedAt', 'desc'),
    limit(50),
  );
  return onSnapshot(connectionsQuery, (snapshot) => {
    callback(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as StudentConnection)));
  }, onError);
}

export async function sendConnectionRequest(recipientUid: string): Promise<void> {
  const senderUid = currentUid();
  if (senderUid === recipientUid) throw new Error('You cannot connect with yourself.');
  const result = await sendConnectionRequestCallable({ recipientUid });
  if (!result.data.success) throw new Error('Could not send this request.');
}

export async function respondToConnection(connection: StudentConnection, status: 'accepted' | 'rejected' | 'cancelled'): Promise<void> {
  const uid = currentUid();
  if (connection.status !== 'pending') throw new Error('This request is no longer pending.');
  const isRequester = connection.requestedBy === uid;
  if (status === 'cancelled' ? !isRequester : isRequester) {
    throw new Error('You cannot perform that action on this request.');
  }
  await updateDoc(doc(db, 'connections', connection.id), { status, updatedAt: serverTimestamp() });
  if (status === 'accepted') await ensureDirectConversation(connection.memberUids);
}

export async function ensureDirectConversation(memberUids: string[]): Promise<string> {
  const uid = currentUid();
  if (memberUids.length !== 2 || !memberUids.includes(uid)) throw new Error('Invalid conversation members.');
  const otherUid = memberUids.find((memberUid) => memberUid !== uid);
  if (!otherUid) throw new Error('A second student is required.');
  const result = await ensureDirectConversationCallable({ otherUid });
  return result.data.conversationId;
}

export function subscribeToConversations(
  callback: (conversations: StudentConversation[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const inboxQuery = query(
    collection(db, 'conversations'),
    where('memberUids', 'array-contains', currentUid()),
    orderBy('lastMessageAt', 'desc'),
    limit(40),
  );
  return onSnapshot(inboxQuery, (snapshot) => {
    callback(snapshot.docs.map(conversationFromSnapshot));
  }, onError);
}

export function subscribeToMessages(
  conversationId: string,
  callback: (messages: StudentMessage[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const messagesQuery = query(
    collection(db, 'conversations', conversationId, 'messages'),
    orderBy('createdAt', 'desc'),
    limit(40),
  );
  return onSnapshot(messagesQuery, (snapshot) => {
    callback(snapshot.docs.map(messageFromSnapshot).reverse());
  }, onError);
}

export async function loadOlderMessages(
  conversationId: string,
  oldestMessageId: string,
): Promise<StudentMessage[]> {
  const oldest = await getDoc(doc(db, 'conversations', conversationId, 'messages', oldestMessageId));
  if (!oldest.exists()) return [];
  const olderQuery = query(
    collection(db, 'conversations', conversationId, 'messages'),
    orderBy('createdAt', 'desc'),
    startAt(oldest),
    limit(41),
  );
  const snapshot = await getDocs(olderQuery);
  return snapshot.docs.slice(1).map(messageFromSnapshot).reverse();
}

export async function sendTextMessage(conversationId: string, rawText: string): Promise<void> {
  currentUid();
  const text = rawText.trim();
  if (!text) throw new Error('Write a message first.');
  if (text.length > MAX_MESSAGE_LENGTH) throw new Error(`Messages are limited to ${MAX_MESSAGE_LENGTH} characters.`);
  await sendChatMessageCallable({ conversationId, text });
}

export async function markConversationRead(conversationId: string): Promise<void> {
  const uid = currentUid();
  await setDoc(doc(db, 'conversations', conversationId, 'reads', uid), {
    uid,
    lastReadAt: serverTimestamp(),
  }, { merge: true });
}

export function subscribeToReadReceipt(
  conversationId: string,
  readerUid: string,
  callback: (lastReadAt: Timestamp | null) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(doc(db, 'conversations', conversationId, 'reads', readerUid), (snapshot) => {
    const value = snapshot.data()?.lastReadAt;
    callback(value instanceof Timestamp ? value : null);
  }, onError);
}

export function subscribeToTyping(
  conversationId: string,
  callback: (typingUids: string[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const uid = currentUid();
  let latest: QueryDocumentSnapshot[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;

  // Re-evaluate freshness every second while someone appears to be typing, so a
  // classmate who closes the tab mid-sentence does not stay "typing" forever.
  const emit = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    const now = Date.now();
    const active = latest
      .filter((item) => item.id !== uid)
      .filter((item) => {
        const updatedAt = item.data().updatedAt;
        return updatedAt instanceof Timestamp && now - updatedAt.toMillis() < 5000;
      })
      .map((item) => item.id);
    callback(active);
    if (active.length > 0) timer = setTimeout(emit, 1000);
  };

  const unsubscribe = onSnapshot(collection(db, 'conversations', conversationId, 'typing'), (snapshot) => {
    latest = snapshot.docs;
    emit();
  }, onError);

  return () => {
    unsubscribe();
    if (timer !== null) clearTimeout(timer);
  };
}

export async function setTypingStatus(conversationId: string, isTyping: boolean): Promise<void> {
  const uid = currentUid();
  const reference = doc(db, 'conversations', conversationId, 'typing', uid);
  if (isTyping) {
    await setDoc(reference, { uid, updatedAt: serverTimestamp() });
  } else {
    await deleteDoc(reference);
  }
}

export async function createStudyGroup(name: string): Promise<string> {
  currentUid();
  const title = name.trim().slice(0, 60);
  if (!title) throw new Error('Add a name for your study group.');
  const result = await createStudyGroupCallable({ name: title });
  return result.data.conversationId;
}

export async function inviteToStudyGroup(conversation: StudentConversation, recipientUid: string): Promise<void> {
  const uid = currentUid();
  if (conversation.type !== 'group' || conversation.createdBy !== uid) {
    throw new Error('Only the group creator can send invitations.');
  }
  const result = await inviteToStudyGroupCallable({ conversationId: conversation.id, recipientUid });
  if (!result.data.success) throw new Error('Could not send this invitation.');
}

export function subscribeToGroupInvites(
  callback: (invites: GroupInvite[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const invitesQuery = query(
    collection(db, 'groupInvites'),
    where('recipientId', '==', currentUid()),
    where('status', '==', 'pending'),
    orderBy('createdAt', 'desc'),
    limit(30),
  );
  return onSnapshot(invitesQuery, (snapshot) => {
    callback(snapshot.docs.map((item) => ({ id: item.id, ...item.data() } as GroupInvite)));
  }, onError);
}

export async function respondToGroupInvite(invite: GroupInvite, accept: boolean): Promise<void> {
  currentUid();
  const result = await respondToGroupInviteCallable({ inviteId: invite.id, accept });
  if (!result.data.success) throw new Error('Could not update the invitation.');
}

export async function leaveStudyGroup(conversationId: string): Promise<void> {
  const uid = currentUid();
  const reference = doc(db, 'conversations', conversationId);
  const snapshot = await getDoc(reference);
  if (!snapshot.exists() || snapshot.data().type !== 'group') throw new Error('Group not found.');
  if (snapshot.data().createdBy === uid) throw new Error('The group creator cannot leave yet. Transfer ownership first.');
  await updateDoc(reference, { memberUids: arrayRemove(uid), updatedAt: serverTimestamp() });
}

export async function hideConversation(conversationId: string): Promise<void> {
  const uid = currentUid();
  await setDoc(doc(db, 'users', uid, 'chatSettings', conversationId), {
    hidden: true,
    updatedAt: serverTimestamp(),
  }, { merge: true });
}

export async function unhideConversation(conversationId: string): Promise<void> {
  await deleteDoc(doc(db, 'users', currentUid(), 'chatSettings', conversationId));
}

export function subscribeToHiddenConversations(
  callback: (hiddenIds: Set<string>) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(collection(db, 'users', currentUid(), 'chatSettings'), (snapshot) => {
    callback(new Set(snapshot.docs.filter((item) => item.data().hidden === true).map((item) => item.id)));
  }, onError);
}

export async function setBlockedUser(otherUid: string, blocked: boolean): Promise<void> {
  const uid = currentUid();
  const reference = doc(db, 'blocks', uid, 'users', otherUid);
  if (blocked) {
    await setDoc(reference, { uid: otherUid, createdAt: serverTimestamp() });
  } else {
    await deleteDoc(reference);
  }
}

export async function getBlockedUids(): Promise<Set<string>> {
  const snapshot = await getDocs(collection(db, 'blocks', currentUid(), 'users'));
  return new Set(snapshot.docs.map((item) => item.id));
}

export async function reportStudent(otherUid: string, reason: string, details: string): Promise<void> {
  const uid = currentUid();
  if (uid === otherUid) throw new Error('You cannot report your own account.');
  const cleanReason = reason.trim().slice(0, 50);
  if (!cleanReason) throw new Error('Choose a reason for your report.');
  await setDoc(doc(collection(db, 'userReports')), {
    reporterUid: uid,
    reportedUid: otherUid,
    reason: cleanReason,
    details: details.trim().slice(0, 1000),
    status: 'open',
    createdAt: serverTimestamp(),
  });
}

export function otherParticipant(conversation: StudentConversation, uid = currentUid()): string | null {
  return conversation.memberUids.find((memberUid) => memberUid !== uid) ?? null;
}

export function isTimestamp(value: unknown): value is Timestamp {
  return value instanceof Timestamp;
}

export function messageCursorId(snapshot: QueryDocumentSnapshot): string {
  return snapshot.id;
}