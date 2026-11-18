import {
  onDisconnect,
  onValue,
  push,
  ref,
  remove,
  serverTimestamp,
  set,
  type Unsubscribe,
} from 'firebase/database';
import { auth, realtimeDb } from './firebase';

export interface StudentPresence {
  online: boolean;
  lastSeen: number | null;
}

export function connectUserPresence(): Unsubscribe {
  const uid = auth.currentUser?.uid;
  if (!uid || !realtimeDb) return () => undefined;

  const connectionRef = push(ref(realtimeDb, `status/${uid}/connections`));
  if (!connectionRef.key) return () => undefined;
  const lastSeenRef = ref(realtimeDb, `status/${uid}/lastSeen`);
  const connectionStateRef = ref(realtimeDb, '.info/connected');
  const unsubscribe = onValue(connectionStateRef, (snapshot) => {
    if (snapshot.val() !== true) return;
    onDisconnect(connectionRef)
      .remove()
      .then(() => onDisconnect(lastSeenRef).set(serverTimestamp()))
      .then(() => set(connectionRef, { state: 'online', lastChanged: serverTimestamp() }))
      .catch((error: unknown) => console.warn('[Presence] Could not update online state.', error));
  });

  return () => {
    unsubscribe();
    onDisconnect(connectionRef).cancel()
      .then(() => remove(connectionRef))
      .catch(() => undefined);
  };
}

export function subscribeToPresence(uid: string, callback: (presence: StudentPresence | null) => void): Unsubscribe {
  if (!realtimeDb) {
    callback(null);
    return () => undefined;
  }

  let connectionValues: Record<string, { state?: string }> = {};
  let lastSeen: number | null = null;
  const emit = () => {
    callback({ online: Object.values(connectionValues).some((item) => item.state === 'online'), lastSeen });
  };
  const unsubscribeConnections = onValue(ref(realtimeDb, `status/${uid}/connections`), (snapshot) => {
    connectionValues = snapshot.val() ?? {};
    emit();
  });
  const unsubscribeLastSeen = onValue(ref(realtimeDb, `status/${uid}/lastSeen`), (snapshot) => {
    const value = snapshot.val();
    lastSeen = typeof value === 'number' ? value : null;
    emit();
  });
  return () => {
    unsubscribeConnections();
    unsubscribeLastSeen();
  };
}