import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Timestamp } from 'firebase/firestore';
import { useStore } from './useStore';
import {
  subscribeToConnections,
  subscribeToConversations,
  subscribeToGroupInvites,
  subscribeToHiddenConversations,
  subscribeToReadReceipt,
  type GroupInvite,
  type StudentConnection,
  type StudentConversation,
} from '../services/messaging';

const MAX_TRACKED_CONVERSATIONS = 40;
const PEEK_DURATION_MS = 5000;
const SETTLE_DELAY_MS = 3000;

export interface MessagePeek {
  key: string;
  conversationId: string;
  title: string;
  text: string;
}

export interface MessagesUnreadValue {
  unreadChats: number;
  pendingRequests: number;
  total: number;
  hasUnread: boolean;
  peek: MessagePeek | null;
}

const EMPTY: MessagesUnreadValue = { unreadChats: 0, pendingRequests: 0, total: 0, hasUnread: false, peek: null };

const MessagesUnreadContext = createContext<MessagesUnreadValue>(EMPTY);

export function useMessagesUnread(): MessagesUnreadValue {
  return useContext(MessagesUnreadContext);
}

/**
 * One set of Firestore listeners for the whole signed-in app shell.
 * Mount once (inside MainApp); read it anywhere with useMessagesUnread().
 */
export function MessagesUnreadProvider({ children }: { children: ReactNode }) {
  const { currentUser } = useStore();
  const uid = currentUser?.uid ?? '';

  const [conversations, setConversations] = useState<StudentConversation[]>([]);
  const [connections, setConnections] = useState<StudentConnection[]>([]);
  const [invites, setInvites] = useState<GroupInvite[]>([]);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [readMap, setReadMap] = useState<Record<string, Timestamp | null>>({});
  const [peek, setPeek] = useState<MessagePeek | null>(null);

  const readSubscriptions = useRef(new Map<string, () => void>());
  const lastAnnouncedKey = useRef('');
  const settled = useRef(false);

  // Base listeners. Errors are logged only; the Messages page shows them to the user.
  useEffect(() => {
    if (!uid) {
      setConversations([]);
      setConnections([]);
      setInvites([]);
      setHidden(new Set());
      setReadMap({});
      return;
    }
    const log = (error: Error) => console.warn('[Messages] unread listener:', error.message);
    const unsubscribers: Array<() => void> = [];
    try {
      unsubscribers.push(
        subscribeToConversations(setConversations, log),
        subscribeToConnections(setConnections, log),
        subscribeToGroupInvites(setInvites, log),
        subscribeToHiddenConversations(setHidden, log),
      );
    } catch (error) {
      // Auth not ready yet: stay quiet; the effect re-runs when the uid changes.
      console.warn('[Messages] could not start unread listeners:', error);
    }
    return () => unsubscribers.forEach((unsubscribe) => unsubscribe());
  }, [uid]);

  // Conversations whose latest message is from someone else.
  const candidates = useMemo(
    () => conversations
      .filter((item) => item.lastMessageSenderId && item.lastMessageSenderId !== uid && item.lastMessageAt && !hidden.has(item.id))
      .slice(0, MAX_TRACKED_CONVERSATIONS),
    [conversations, hidden, uid],
  );
  const candidateKey = candidates.map((item) => item.id).join('|');
  const candidateIds = useMemo(() => (candidateKey ? candidateKey.split('|') : []), [candidateKey]);

  // One read-receipt listener per candidate conversation; add/remove as the set changes.
  useEffect(() => {
    if (!uid) return;
    const wanted = new Set(candidateIds);
    let pruned = false;
    readSubscriptions.current.forEach((unsubscribe, id) => {
      if (!wanted.has(id)) {
        unsubscribe();
        readSubscriptions.current.delete(id);
        pruned = true;
      }
    });
    if (pruned) {
      setReadMap((previous) => Object.fromEntries(Object.entries(previous).filter(([id]) => wanted.has(id))));
    }
    wanted.forEach((id) => {
      if (readSubscriptions.current.has(id)) return;
      readSubscriptions.current.set(
        id,
        subscribeToReadReceipt(
          id,
          uid,
          (lastReadAt) => setReadMap((previous) => ({ ...previous, [id]: lastReadAt })),
          (error) => console.warn('[Messages] read-receipt listener:', error.message),
        ),
      );
    });
  }, [candidateIds, uid]);

  useEffect(() => () => {
    readSubscriptions.current.forEach((unsubscribe) => unsubscribe());
    readSubscriptions.current.clear();
  }, []);

  const unreadConversations = useMemo(
    () => candidates.filter((item) => {
      const lastReadAt = readMap[item.id];
      if (lastReadAt === undefined) return false; // still loading: avoid a false flash
      return lastReadAt === null || lastReadAt.toMillis() < (item.lastMessageAt?.toMillis() ?? 0);
    }),
    [candidates, readMap],
  );

  const pendingRequests = useMemo(
    () => connections.filter((item) => item.status === 'pending' && item.requestedBy !== uid).length + invites.length,
    [connections, invites, uid],
  );

  const unreadChats = unreadConversations.length;
  const total = unreadChats + pendingRequests;

  // Announce a brand-new message with a short "peek" (never for the initial load).
  const newest = unreadConversations[0];
  const newestKey = newest ? `${newest.id}:${newest.lastMessageAt?.toMillis() ?? 0}` : '';
  const newestRef = useRef<StudentConversation | undefined>(undefined);
  newestRef.current = newest;

  useEffect(() => {
    settled.current = false;
    if (!uid) return;
    const timer = setTimeout(() => { settled.current = true; }, SETTLE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [uid]);

  useEffect(() => {
    const current = newestRef.current;
    if (!current || !newestKey || newestKey === lastAnnouncedKey.current) return;
    lastAnnouncedKey.current = newestKey;
    if (!settled.current) return; // initial load: remember it, don't announce it
    setPeek({
      key: newestKey,
      conversationId: current.id,
      title: current.type === 'group' ? current.title : '',
      text: current.lastMessageText,
    });
  }, [newestKey]);

  useEffect(() => {
    if (!peek) return;
    const timer = setTimeout(() => setPeek(null), PEEK_DURATION_MS);
    return () => clearTimeout(timer);
  }, [peek]);

  // Installed-PWA home-screen badge (supported browsers only).
  useEffect(() => {
    const nav = navigator as Navigator & {
      setAppBadge?: (count?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    try {
      if (total > 0) void nav.setAppBadge?.(total)?.catch(() => undefined);
      else void nav.clearAppBadge?.()?.catch(() => undefined);
    } catch {
      // Badging API unavailable: ignore.
    }
  }, [total]);

  useEffect(() => () => {
    const nav = navigator as Navigator & { clearAppBadge?: () => Promise<void> };
    try { void nav.clearAppBadge?.()?.catch(() => undefined); } catch { /* ignore */ }
  }, []);

  const value = useMemo<MessagesUnreadValue>(
    () => ({ unreadChats, pendingRequests, total, hasUnread: total > 0, peek }),
    [unreadChats, pendingRequests, total, peek],
  );

  return <MessagesUnreadContext.Provider value={value}>{children}</MessagesUnreadContext.Provider>;
}
