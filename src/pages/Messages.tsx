import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowLeft,
  Ban,
  Bell,
  Check,
  CheckCheck,
  ChevronDown,
  Contact,
  Flag,
  LoaderCircle,
  MessageCircle,
  MoreHorizontal,
  Paperclip,
  Plus,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  UserPlus,
  UsersRound,
  X, Lock,
} from 'lucide-react';
import type { Timestamp } from 'firebase/firestore';
import { useNavigate } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ROUTES } from '../routes';
import { useStore } from '../hooks/useStore';
import { usePremium } from '../hooks/usePremium';
import './Messages.css';
import VerifyEmailBanner from '../components/VerifyEmailBanner';
import {
  createStudyGroup,
  describeMessagingError,
  ensureDirectConversation,
  getBlockedUids,
  getMyPublicProfile,
  getPublicProfiles,
  hideConversation,
  inviteToStudyGroup,
  isValidUsername,
  leaveStudyGroup,
  loadOlderMessages,
  markConversationRead,
  MAX_GROUP_MEMBERS,
  MAX_MESSAGE_LENGTH,
  otherParticipant,
  removePublicAvatar,
  reportStudent,
  respondToConnection,
  respondToGroupInvite,
  savePublicProfile,
  searchStudents,
  sendConnectionRequest,
  sendTextMessage,
  setTypingStatus,
  setBlockedUser,
  subscribeToConnections,
  subscribeToConversations,
  subscribeToGroupInvites,
  subscribeToMessages,
  subscribeToHiddenConversations,
  subscribeToReadReceipt,
  subscribeToTyping,
  unhideConversation,
  uploadPublicAvatar,
  type GroupInvite,
  type PublicStudentProfile,
  type StudentConnection,
  type StudentConversation,
  type StudentMessage,
} from '../services/messaging';
import { subscribeToPresence, type StudentPresence } from '../services/presence';

type MessagesTab = 'inbox' | 'discover' | 'requests' | 'groups' | 'friends';

const tabs: { id: MessagesTab; label: string; short?: string; icon: typeof MessageCircle }[] = [
  { id: 'inbox', label: 'Inbox', icon: MessageCircle },
  { id: 'discover', label: 'Discover', icon: Search },
  { id: 'requests', label: 'Requests', icon: UserPlus },
  { id: 'groups', label: 'Study groups', short: 'Groups', icon: UsersRound },
  { id: 'friends', label: 'Friends', icon: Contact },
];

const reportReasons = ['Spam or unwanted messages', 'Impersonation', 'Harassment or bullying', 'Inappropriate content', 'Other'];

function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] ?? '').join('').toUpperCase() || 'S';
}

function formattedTime(value?: { toDate?: () => Date }): string {
  if (!value?.toDate) return '';
  const date = value.toDate();
  const today = new Date();
  if (date.toDateString() === today.toDateString()) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function Avatar({
  name,
  url,
  size = 'regular',
  group = false,
}: {
  name: string;
  url?: string;
  size?: 'small' | 'regular' | 'large';
  group?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [url]);
  return (
    <span className={`message-avatar message-avatar-${size}${group ? ' message-avatar-group' : ''}`}>
      {url && !failed ? <img src={url} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} /> : group ? <UsersRound size={size === 'small' ? 16 : 20} /> : initials(name)}
    </span>
  );
}

function StudentLabel({ profile, fallback = 'StudiByte student' }: { profile?: PublicStudentProfile; fallback?: string }) {
  const name = profile?.displayName || fallback;
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar name={name} url={profile?.avatarUrl} />
      <span className="min-w-0 text-left">
        <span className="block truncate text-sm font-bold text-content-primary">{name}</span>
        <span className="block truncate text-xs text-content-muted">@{profile?.username || 'student'}</span>
      </span>
    </span>
  );
}

function timestampLabel(message: StudentMessage): string {
  return formattedTime(message.createdAt);
}

export default function Messages() {
  const { currentUser, profile } = useStore();
  const uid = currentUser?.uid ?? '';
  const [tab, setTab] = useState<MessagesTab>('inbox');
  const [myProfile, setMyProfile] = useState<PublicStudentProfile | null>(null);
  const [conversations, setConversations] = useState<StudentConversation[]>([]);
  const [connections, setConnections] = useState<StudentConnection[]>([]);
  const [groupInvites, setGroupInvites] = useState<GroupInvite[]>([]);
  const [publicProfiles, setPublicProfiles] = useState<Record<string, PublicStudentProfile>>({});
  const [blockedUids, setBlockedUids] = useState<Set<string>>(new Set());
  const [hiddenConversationIds, setHiddenConversationIds] = useState<Set<string>>(new Set());
  const [showHidden, setShowHidden] = useState(false);
  const [activeConversationId, setActiveConversationId] = useState('');
  const [messages, setMessages] = useState<StudentMessage[]>([]);
  const [olderMessages, setOlderMessages] = useState<StudentMessage[]>([]);
  const [otherReadAt, setOtherReadAt] = useState<Timestamp | null>(null);
  const [typingUids, setTypingUids] = useState<string[]>([]);
  const [presence, setPresence] = useState<StudentPresence | null>(null);
  const [hasOlderMessages, setHasOlderMessages] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const navigate = useNavigate();
  // Premium: starting new chats and creating/inviting to study groups need Premium.
  // (Replying to chats and accepting invitations stay free.) The server enforces this too.
  const { loading: premiumLoading, isPremium } = usePremium();
  const locked = !premiumLoading && !isPremium;
  const goPremium = () => navigate(ROUTES.app.premium);
  const reduceMotion = useReducedMotion();
  const [chatSearch, setChatSearch] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [friendSearch, setFriendSearch] = useState('');
  const [searchResults, setSearchResults] = useState<PublicStudentProfile[]>([]);
  const [searching, setSearching] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [modal, setModal] = useState<'profile' | 'new-group' | 'report' | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportTarget, setReportTarget] = useState<PublicStudentProfile | null>(null);
  const [reportReason, setReportReason] = useState(reportReasons[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [profileDraft, setProfileDraft] = useState({
    username: '',
    displayName: profile?.fullName || currentUser?.displayName || '',
    biography: '',
    institution: profile?.department || 'POLYIBADAN',
    institutionVisible: false,
    avatarUrl: currentUser?.photoURL || '',
  });
  const [groupName, setGroupName] = useState('');
  const [inviteSearch, setInviteSearch] = useState('');
  const [inviteResults, setInviteResults] = useState<PublicStudentProfile[]>([]);
  const messageEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const typingTimerRef = useRef<number | null>(null);
  const typingConversationRef = useRef('');
  const toastTimerRef = useRef<number | null>(null);

  const activeConversation = conversations.find((item) => item.id === activeConversationId) ?? null;
  const activeOtherUid = activeConversation?.type === 'direct' ? otherParticipant(activeConversation, uid) : null;
  const activeOtherProfile = activeOtherUid ? publicProfiles[activeOtherUid] : undefined;
  const activeName = activeConversation?.type === 'group'
    ? activeConversation.title
    : activeOtherProfile?.displayName || 'StudiByte student';

  // Older pages live in their own state so a new live snapshot never wipes them.
  const allMessages = useMemo(() => {
    const liveIds = new Set(messages.map((item) => item.id));
    return [...olderMessages.filter((item) => !liveIds.has(item.id)), ...messages];
  }, [olderMessages, messages]);
  const lastMessageId = messages[messages.length - 1]?.id ?? '';

  const friendCount = connections.filter((item) => item.status === 'accepted').length;
  const friends = useMemo(() => {
    const term = friendSearch.trim().replace(/^@/, '').toLowerCase();
    return connections
      .filter((item) => item.status === 'accepted')
      .map((item) => {
        const friendUid = item.memberUids.find((memberUid) => memberUid !== uid) ?? '';
        return { connection: item, uid: friendUid, profile: publicProfiles[friendUid] };
      })
      .filter((item) => item.uid)
      .filter((item) => !term || `${item.profile?.displayName ?? ''} ${item.profile?.username ?? ''} ${item.profile?.biography ?? ''}`.toLowerCase().includes(term))
      .sort((a, b) => (a.profile?.displayName ?? '\uffff').localeCompare(b.profile?.displayName ?? '\uffff', undefined, { sensitivity: 'base' }));
  }, [connections, friendSearch, publicProfiles, uid]);

  const unreadRequests = connections.filter((item) => item.status === 'pending' && item.requestedBy !== uid).length + groupInvites.length;
  const incomingRequests = connections.filter((item) => item.status === 'pending' && item.requestedBy !== uid);
  const outgoingRequests = connections.filter((item) => item.status === 'pending' && item.requestedBy === uid);
  const visibleConversations = useMemo(() => conversations.filter((conversation) => {
    if (hiddenConversationIds.has(conversation.id) !== showHidden) return false;
    if (tab === 'groups' && conversation.type !== 'group') return false;
    if (tab === 'inbox' && conversation.type !== 'direct') return false;
    const contactUid = conversation.type === 'direct' ? otherParticipant(conversation, uid) : null;
    const contact = contactUid ? publicProfiles[contactUid] : undefined;
    const haystack = `${conversation.title} ${contact?.displayName ?? ''} ${contact?.username ?? ''} ${conversation.lastMessageText}`.toLowerCase();
    return haystack.includes(chatSearch.toLowerCase());
  }), [chatSearch, conversations, hiddenConversationIds, publicProfiles, showHidden, tab, uid]);

  useEffect(() => {
    if (!uid) return;
    let active = true;
    const reportListenerError = (cause: Error) => {
      if (active) setError(describeMessagingError(cause));
    };
    getMyPublicProfile().then((value) => {
      if (active) setMyProfile(value);
    }).catch((cause: unknown) => { if (active) setError(describeMessagingError(cause)); });
    const unsubscribeConversations = subscribeToConversations(setConversations, reportListenerError);
    const unsubscribeConnections = subscribeToConnections(setConnections, reportListenerError);
    const unsubscribeInvites = subscribeToGroupInvites(setGroupInvites, reportListenerError);
    const unsubscribeHidden = subscribeToHiddenConversations(setHiddenConversationIds, reportListenerError);
    getBlockedUids().then((value) => { if (active) setBlockedUids(value); }).catch(() => undefined);
    return () => {
      active = false;
      unsubscribeConversations();
      unsubscribeConnections();
      unsubscribeInvites();
      unsubscribeHidden();
    };
  }, [uid]);

  const participantKey = useMemo(() => Array.from(new Set([
    ...conversations.flatMap((item) => item.memberUids),
    ...connections.flatMap((item) => item.memberUids),
  ])).filter((memberUid) => memberUid && memberUid !== uid).join(','), [conversations, connections, uid]);

  useEffect(() => {
    if (!participantKey) return;
    let active = true;
    getPublicProfiles(participantKey.split(',')).then((items) => {
      if (active) setPublicProfiles((current) => ({ ...current, ...items }));
    }).catch(() => undefined);
    return () => { active = false; };
  }, [participantKey]);

  useEffect(() => {
    if (tab !== 'discover' || studentSearch.trim().replace(/^@/, '').length < 2) {
      setSearchResults([]);
      return;
    }
    let active = true;
    setSearching(true);
    const timer = window.setTimeout(() => {
      searchStudents(studentSearch).then((items) => {
        if (active) setSearchResults(items);
      }).catch((cause: unknown) => {
        if (active) setError(describeMessagingError(cause));
      }).finally(() => { if (active) setSearching(false); });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [studentSearch, tab]);

  useEffect(() => {
    if (tab !== 'groups' || inviteSearch.trim().replace(/^@/, '').length < 2) {
      setInviteResults([]);
      return;
    }
    let active = true;
    const timer = window.setTimeout(() => {
      searchStudents(inviteSearch).then((items) => {
        if (active) setInviteResults(items.filter((item) => !activeConversation?.memberUids.includes(item.uid)));
      }).catch(() => undefined);
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [activeConversation, inviteSearch, tab]);

  useEffect(() => {
    setOlderMessages([]);
    if (!activeConversationId) {
      setMessages([]);
      setOtherReadAt(null);
      return;
    }
    setHasOlderMessages(true);
    const unsubscribe = subscribeToMessages(activeConversationId, setMessages, (cause) => setError(describeMessagingError(cause)));
    markConversationRead(activeConversationId).catch(() => undefined);
    return unsubscribe;
  }, [activeConversationId]);

  useEffect(() => {
    if (!activeConversation || activeConversation.type !== 'direct' || !activeOtherUid) {
      setOtherReadAt(null);
      return;
    }
    return subscribeToReadReceipt(activeConversation.id, activeOtherUid, setOtherReadAt);
  }, [activeConversation, activeOtherUid]);

  useEffect(() => {
    if (activeConversation?.type !== 'direct' || !activeOtherUid) {
      setPresence(null);
      return;
    }
    return subscribeToPresence(activeOtherUid, setPresence);
  }, [activeConversation?.type, activeOtherUid]);

  useEffect(() => {
    if (!activeConversationId) {
      setTypingUids([]);
      return;
    }
    const unsubscribe = subscribeToTyping(activeConversationId, setTypingUids);
    return () => {
      unsubscribe();
      setTypingUids([]);
      if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
      if (typingConversationRef.current === activeConversationId) {
        typingConversationRef.current = '';
        setTypingStatus(activeConversationId, false).catch(() => undefined);
      }
    };
  }, [activeConversationId]);

  useEffect(() => {
    const latestMessage = messages[messages.length - 1];
    if (activeConversationId && latestMessage && latestMessage.senderId !== uid) {
      markConversationRead(activeConversationId).catch(() => undefined);
    }
  }, [activeConversationId, messages, uid]);

  // Keyed to the newest message id (not the count): the live window stays at 40 messages.
  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [lastMessageId, activeConversationId]);

  useEffect(() => () => {
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
  }, []);

  // Tracks the on-screen keyboard so the composer sits just above it on every phone
  // (iOS Safari and Android Chrome both shrink the visual viewport, not the layout one).
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement;
    const update = () => {
      const offset = Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop));
      root.style.setProperty('--message-keyboard-offset', offset > 80 ? `${offset}px` : '0px');
      // The open chat is pinned to the part of the screen that is actually visible,
      // so when the keyboard opens the header stays on screen instead of scrolling away.
      root.style.setProperty('--message-vv-top', `${Math.round(viewport.offsetTop)}px`);
      root.style.setProperty('--message-vv-height', `${Math.round(viewport.height)}px`);
    };
    update();
    const onResize = () => {
      update();
      // Keep the newest message in view when the keyboard opens or closes.
      if (document.documentElement.classList.contains('message-chat-open')) {
        window.requestAnimationFrame(() => messageEndRef.current?.scrollIntoView({ block: 'end' }));
      }
    };
    viewport.addEventListener('resize', onResize);
    viewport.addEventListener('scroll', update);
    return () => {
      viewport.removeEventListener('resize', onResize);
      viewport.removeEventListener('scroll', update);
      root.style.removeProperty('--message-keyboard-offset');
      root.style.removeProperty('--message-vv-top');
      root.style.removeProperty('--message-vv-height');
    };
  }, []);

  // While a conversation is open the bottom nav is hidden (like WhatsApp/Telegram),
  // so the message box always sits at the bottom edge and can never be covered.
  useEffect(() => {
    if (!mobileChatOpen) return;
    const root = document.documentElement;
    root.classList.add('message-chat-open');
    return () => root.classList.remove('message-chat-open');
  }, [mobileChatOpen]);

  function showToast(message: string) {
    setToast(message);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(''), 2600);
  }

  async function runAction(action: () => Promise<void>, success?: string) {
    setError('');
    setBusy(true);
    try {
      await action();
      if (success) showToast(success);
    } catch (cause) {
      setError(describeMessagingError(cause));
    } finally {
      setBusy(false);
    }
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await runAction(async () => {
      await savePublicProfile(profileDraft);
      setMyProfile(await getMyPublicProfile());
      setModal(null);
    }, 'Your student profile is ready.');
  }

  async function uploadAvatar(file?: File) {
    if (!file) return;
    await runAction(async () => {
      const avatarUrl = await uploadPublicAvatar(file);
      setProfileDraft((current) => ({ ...current, avatarUrl }));
      if (myProfile) {
        await savePublicProfile({ ...myProfile, avatarUrl });
        setMyProfile(await getMyPublicProfile());
      }
    }, 'Profile picture updated.');
  }

  async function openConversation(conversation: StudentConversation) {
    setActiveConversationId(conversation.id);
    setMobileChatOpen(true);
    setMenuOpen(false);
    if (conversation.type === 'direct') {
      const blocked = await getBlockedUids().catch(() => new Set<string>());
      setBlockedUids(blocked);
    }
  }

  async function startDirectChat(otherUid: string) {
    setError('');
    setBusy(true);
    try {
      const conversationId = await ensureDirectConversation([uid, otherUid]);
      setTab('inbox');
      setActiveConversationId(conversationId);
      setMobileChatOpen(true);
    } catch (cause) {
      setError(describeMessagingError(cause));
    } finally {
      setBusy(false);
    }
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeConversation || !draft.trim() || busy) return; // busy: blocks double-send via Enter
    const message = draft;
    const conversationId = activeConversation.id;
    setDraft('');
    stopTyping(conversationId);
    setError('');
    setBusy(true);
    try {
      await sendTextMessage(conversationId, message);
    } catch (cause) {
      setDraft((current) => current || message); // never lose the student's text on failure
      setError(describeMessagingError(cause));
    } finally {
      setBusy(false);
    }
  }

  function stopTyping(conversationId: string) {
    if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = null;
    if (typingConversationRef.current === conversationId) {
      typingConversationRef.current = '';
      setTypingStatus(conversationId, false).catch(() => undefined);
    }
  }

  function updateDraft(value: string) {
    setDraft(value);
    if (!activeConversationId) return;
    if (!value.trim()) {
      stopTyping(activeConversationId);
      return;
    }
    if (typingConversationRef.current !== activeConversationId) {
      typingConversationRef.current = activeConversationId;
      setTypingStatus(activeConversationId, true).catch(() => undefined);
    }
    if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => stopTyping(activeConversationId), 1500);
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
    }
  }

  async function loadOlder() {
    const firstMessage = allMessages[0];
    if (!activeConversation || !firstMessage || loadingOlder || !hasOlderMessages) return;
    setLoadingOlder(true);
    try {
      const older = await loadOlderMessages(activeConversation.id, firstMessage.id);
      setOlderMessages((current) => [...older, ...current]);
      setHasOlderMessages(older.length >= 40);
    } catch {
      setError('Could not load older messages. Check your connection and try again.');
    } finally {
      setLoadingOlder(false);
    }
  }

  function connectionFor(otherUid: string): StudentConnection | undefined {
    return connections.find((item) => item.memberUids.includes(otherUid));
  }

  function renderConnectAction(student: PublicStudentProfile) {
    const connection = connectionFor(student.uid);
    if (connection?.status === 'accepted') {
      return <button className="message-action message-action-primary" type="button" onClick={() => startDirectChat(student.uid)} disabled={busy}><MessageCircle size={15} /> Message</button>;
    }
    if (connection?.status === 'pending' && connection.requestedBy === uid) {
      return <button className="message-action" type="button" disabled><ClockLabel /></button>;
    }
    if (blockedUids.has(student.uid)) {
      return <button className="message-action" type="button" disabled><Ban size={14} /> Blocked</button>;
    }
    if (locked) {
      return <button className="message-action message-action-primary" type="button" onClick={goPremium}><Lock size={14} /> Connect <span className="message-pro-badge">PRO</span></button>;
    }
    return <button className="message-action message-action-primary" type="button" onClick={() => runAction(() => sendConnectionRequest(student.uid), 'Connection request sent.')} disabled={busy}><UserPlus size={15} /> Connect</button>;
  }

  async function submitReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reportTarget) return;
    await runAction(async () => {
      await reportStudent(reportTarget.uid, reportReason, reportDetails);
      setModal(null);
      setReportDetails('');
    }, 'Report received. Thank you.');
  }

  async function createGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked) { setModal(null); goPremium(); return; }
    await runAction(async () => {
      const id = await createStudyGroup(groupName);
      setGroupName('');
      setModal(null);
      setTab('groups');
      setActiveConversationId(id);
      setMobileChatOpen(true);
    }, 'Study group created.');
  }

  async function inviteStudent(student: PublicStudentProfile) {
    if (!activeConversation) return;
    if (locked) { goPremium(); return; }
    await runAction(() => inviteToStudyGroup(activeConversation, student.uid), `Invitation sent to @${student.username}.`);
    setInviteSearch('');
  }

  const requestCard = (connection: StudentConnection, incoming: boolean) => {
    const otherUid = connection.memberUids.find((memberUid) => memberUid !== uid) ?? '';
    const student = publicProfiles[otherUid];
    return (
      <div className="message-list-row" key={connection.id}>
        <StudentLabel profile={student} />
        <div className="flex shrink-0 items-center gap-2">
          {incoming ? (
            <>
              <button className="message-icon-action message-icon-action-accept" type="button" aria-label="Accept connection request" onClick={() => runAction(() => respondToConnection(connection, 'accepted'), 'You are now connected.')}><Check size={17} /></button>
              <button className="message-icon-action" type="button" aria-label="Reject connection request" onClick={() => runAction(() => respondToConnection(connection, 'rejected'), 'Request declined.')}><X size={17} /></button>
            </>
          ) : (
            <button className="message-action" type="button" onClick={() => runAction(() => respondToConnection(connection, 'cancelled'), 'Request cancelled.')}><X size={14} /> Cancel</button>
          )}
        </div>
      </div>
    );
  };

  return (
    <main className="messages-page min-h-full bg-surface-base pb-24 text-content-primary">
      <div className="messages-wrap mx-auto w-full max-w-6xl px-4 pb-8 pt-5 sm:px-6 lg:px-8">
        <header className="mb-5 flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <button className="message-icon-action" type="button" aria-label="Back" title="Back" onClick={() => navigate(ROUTES.app.more)}><ArrowLeft size={17} /></button>
            <div className="min-w-0">
              <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.16em] text-content-muted">STUDY TOGETHER</p>
              <h1 className="text-2xl font-black text-content-primary sm:text-3xl">Messages</h1>
              <p className="mt-1 text-xs text-content-secondary">Find your people. Share the work.</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {myProfile && <span className="hidden text-xs font-medium text-content-secondary sm:block">@{myProfile.username}</span>}
            <button className="message-icon-action" type="button" aria-label="Edit your public profile" title="Edit public profile" onClick={() => setModal('profile')}><Settings2 size={17} /></button>
            {tab === 'groups' && <button className="message-action message-action-primary" type="button" onClick={() => (locked ? goPremium() : setModal('new-group'))}>{locked ? <Lock size={14} /> : <Plus size={15} />}<span className="hidden sm:inline">New group</span>{locked && <span className="message-pro-badge">PRO</span>}</button>}
          </div>
        </header>

        {/* Everything below the header scrolls inside this box on phones, so the header never moves. */}
        <div className="messages-body">

        {/* Shown only while the email is unverified: chat functions require a verified email. */}
        <VerifyEmailBanner />

        {locked && (tab === 'discover' || tab === 'groups') && (
          <div className="message-premium-note" role="note">
            <Lock size={16} />
            <p>
              <strong>Premium feature.</strong> Starting new chats and creating or inviting to study groups need Premium.
              You can still reply to chats and accept invitations for free.
            </p>
            <button type="button" className="message-action message-action-primary" onClick={goPremium}>See Premium</button>
          </div>
        )}

        <div className="message-tabs" role="tablist" aria-label="Message sections">
          {tabs.map((item) => {
            const Icon = item.icon;
            return (
              <button key={item.id} role="tab" aria-selected={tab === item.id} className={tab === item.id ? 'is-active' : ''} type="button" onClick={() => { setTab(item.id); setMobileChatOpen(false); setError(''); }}>
                {tab === item.id && (
                  <motion.span
                    layoutId="message-tab-pill"
                    className="message-tab-pill"
                    transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 40 }}
                  />
                )}
                <Icon size={16} />
                <span className={item.short ? 'hidden sm:inline' : undefined}>{item.label}</span>
                {item.short && <span className="sm:hidden">{item.short}</span>}
                {item.id === 'requests' && unreadRequests > 0 && <span className="message-tab-count">{unreadRequests}</span>}
              </button>
            );
          })}
        </div>

        {!myProfile ? (
          <section className="message-setup-panel">
            <div className="message-setup-icon"><ShieldCheck size={21} /></div>
            <div className="message-setup-copy min-w-0 flex-1">
              <h2 className="text-base font-bold text-content-primary">Set up your student profile</h2>
              <p className="mt-1 text-xs leading-relaxed text-content-secondary">Choose a unique username so classmates can find you. Your institution stays private unless you choose to show it.</p>
            </div>
            <button className="message-action message-action-primary" type="button" onClick={() => setModal('profile')}>Create profile <ChevronDown size={14} className="-rotate-90" /></button>
          </section>
        ) : (
          <>
            {tab === 'inbox' || tab === 'groups' ? (
              <section className={`message-workspace${mobileChatOpen ? ' mobile-chat-open' : ''}`}>
                <aside className="message-list-panel">
                  <div className="message-list-toolbar">
                    <label className="message-search-field"><Search size={16} /><input value={chatSearch} onChange={(event) => setChatSearch(event.target.value)} placeholder={tab === 'groups' ? 'Search study groups' : 'Search conversations'} aria-label="Search conversations" />{chatSearch && <button type="button" onClick={() => setChatSearch('')} aria-label="Clear search"><X size={14} /></button>}</label>
                    {tab === 'inbox' && <button className="message-icon-action" type="button" aria-label={showHidden ? 'Show inbox' : 'Show hidden conversations'} title={showHidden ? 'Show inbox' : 'Hidden conversations'} onClick={() => setShowHidden((value) => !value)}><Archive size={16} /></button>}
                    {tab === 'groups' && <button className="message-icon-action sm:hidden" type="button" aria-label="Create study group" onClick={() => (locked ? goPremium() : setModal('new-group'))}>{locked ? <Lock size={16} /> : <Plus size={18} />}</button>}
                  </div>
                  <div className="message-list-scroll">
                    {visibleConversations.map((conversation) => {
                      const contactUid = conversation.type === 'direct' ? otherParticipant(conversation, uid) : null;
                      const contact = contactUid ? publicProfiles[contactUid] : undefined;
                      const blockedByYou = !!contactUid && blockedUids.has(contactUid);
                      const title = conversation.type === 'group' ? conversation.title : contact?.displayName || 'StudiByte student';
                      return (
                        <button className={`message-list-row message-conversation-row${conversation.id === activeConversationId ? ' is-selected' : ''}`} key={conversation.id} type="button" onClick={() => { if (showHidden) runAction(() => unhideConversation(conversation.id), 'Conversation restored.'); openConversation(conversation); }}>
                          <Avatar name={title} url={contact?.avatarUrl} group={conversation.type === 'group'} />
                          <span className="min-w-0 flex-1 text-left">
                            <span className="flex items-center justify-between gap-2"><strong className="truncate text-sm font-bold text-content-primary">{title}</strong><time className="shrink-0 text-[10px] text-content-muted">{formattedTime(conversation.lastMessageAt)}</time></span>
                            <span className="mt-1 block truncate text-xs text-content-secondary">{blockedByYou ? 'Blocked by you' : `${conversation.lastMessageSenderId === uid && conversation.lastMessageText ? 'You: ' : ''}${conversation.lastMessageText || (conversation.type === 'group' ? 'Study group created' : 'You are connected')}`}</span>
                          </span>
                        </button>
                      );
                    })}
                    {visibleConversations.length === 0 && <EmptyState icon={<MessageCircle size={20} />} title={tab === 'groups' ? 'No study groups yet' : 'No conversations yet'} detail={tab === 'groups' ? 'Create a group to study together.' : 'Find a student by username to get started.'} action={tab === 'groups' ? <button className="message-action message-action-primary" type="button" onClick={() => setModal('new-group')}><Plus size={15} /> Create a group</button> : <button className="message-action message-action-primary" type="button" onClick={() => setTab('discover')}><Search size={15} /> Find students</button>} />}
                  </div>
                </aside>

                <section className={`message-chat-panel${mobileChatOpen ? ' is-mobile-visible' : ''}`} aria-label="Conversation">
                  {activeConversation ? (
                    <>
                      <header className="message-chat-header">
                        <button className="message-icon-action message-back-button" type="button" aria-label="Back to conversation list" onClick={() => setMobileChatOpen(false)}><ArrowLeft size={18} /></button>
                        <Avatar name={activeName} url={activeOtherProfile?.avatarUrl} group={activeConversation.type === 'group'} size="small" />
                        <div className="min-w-0 flex-1">
                          <h2 className="truncate text-sm font-bold text-content-primary">{activeName}</h2>
                          <p className="truncate text-[10px] text-content-muted">{typingUids.length ? `${typingUids.length} ${typingUids.length === 1 ? 'student' : 'students'} typing...` : activeConversation.type === 'group' ? `${activeConversation.memberUids.length} members` : presence?.online ? 'Online' : presence?.lastSeen ? `Last seen ${new Date(presence.lastSeen).toLocaleString()}` : activeOtherProfile?.username ? `@${activeOtherProfile.username}` : 'Connected'}</p>
                        </div>
                        <div className="relative">
                          <button className="message-icon-action" type="button" aria-label="Conversation options" onClick={() => setMenuOpen((open) => !open)}><MoreHorizontal size={19} /></button>
                          {menuOpen && <div className="message-menu">
                            {activeConversation.type === 'group' && activeConversation.createdBy === uid && <button type="button" onClick={() => { setInviteSearch(''); setTab('groups'); setMenuOpen(false); document.getElementById('group-invite-search')?.focus(); }}><UserPlus size={15} /> Invite a student</button>}
                            {activeConversation.type === 'direct' && activeOtherUid && <button type="button" onClick={() => { setBlockedUser(activeOtherUid, !blockedUids.has(activeOtherUid)).then(() => getBlockedUids().then(setBlockedUids)).then(() => showToast(blockedUids.has(activeOtherUid) ? 'Student unblocked.' : 'Student blocked.')).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Could not update block.')); setMenuOpen(false); }}><Ban size={15} /> {blockedUids.has(activeOtherUid) ? 'Unblock student' : 'Block student'}</button>}
                            {activeConversation.type === 'direct' && activeOtherProfile && <button type="button" onClick={() => { setReportTarget(activeOtherProfile); setModal('report'); setMenuOpen(false); }}><Flag size={15} /> Report student</button>}
                            {activeConversation.type === 'group' && activeConversation.createdBy !== uid && <button type="button" onClick={() => { runAction(() => leaveStudyGroup(activeConversation.id), 'You left the group.'); setActiveConversationId(''); setMobileChatOpen(false); setMenuOpen(false); }}><UsersRound size={15} /> Leave group</button>}
                            <button type="button" onClick={() => { runAction(() => hideConversation(activeConversation.id), 'Conversation hidden from your inbox.'); setActiveConversationId(''); setMobileChatOpen(false); setMenuOpen(false); }}><X size={15} /> Hide conversation</button>
                          </div>}
                        </div>
                      </header>

                      {activeConversation.type === 'group' && activeConversation.createdBy === uid && (
                        <div className="message-invite-strip">
                          <UserPlus size={15} />
                          <label className="message-search-field"><Search size={14} /><input id="group-invite-search" value={inviteSearch} onChange={(event) => setInviteSearch(event.target.value)} placeholder="Invite by username" aria-label="Invite a student by username" /></label>
                          {inviteResults.slice(0, 3).map((student) => <button key={student.uid} type="button" onClick={() => inviteStudent(student)}>+ @{student.username}</button>)}
                          <span className="ml-auto shrink-0 text-[10px] text-content-muted">{activeConversation.memberUids.length}/{MAX_GROUP_MEMBERS}</span>
                        </div>
                      )}

                      {activeConversation.type === 'direct' && activeOtherUid && blockedUids.has(activeOtherUid) && <div className="message-block-notice"><Ban size={14} /><span>You blocked this student. Messages are paused.</span><button type="button" onClick={() => runAction(async () => { await setBlockedUser(activeOtherUid, false); setBlockedUids(await getBlockedUids()); }, 'Student unblocked.')}>Unblock</button></div>}

                      <div className="message-history" role="log" aria-live="polite" aria-label="Conversation messages">
                        {hasOlderMessages && messages.length >= 40 && <button className="message-load-older" type="button" onClick={loadOlder} disabled={loadingOlder}>{loadingOlder ? <LoaderCircle size={14} className="animate-spin" /> : <ArrowDown size={14} className="rotate-180" />} Load older messages</button>}
                        {allMessages.map((message) => {
                          const mine = message.senderId === uid;
                          const sender = !mine && activeConversation.type === 'group' ? publicProfiles[message.senderId]?.displayName || 'Student' : '';
                          return (
                            <div key={message.id} className={`message-row ${mine ? 'is-mine' : ''}`}>
                              <div className={`message-bubble ${mine ? 'is-mine' : ''}`}>
                                {sender && <span className="mb-1 block text-[10px] font-bold text-emerald-500">{sender}</span>}
                                <p>{message.text}</p>
                                <span className="message-time">{timestampLabel(message)}{mine && <span title={otherReadAt && message.createdAt && otherReadAt.toMillis() >= message.createdAt.toMillis() ? 'Read' : 'Sent'} className="inline-flex"><CheckCheck size={12} aria-label={otherReadAt && message.createdAt && otherReadAt.toMillis() >= message.createdAt.toMillis() ? 'Read' : 'Sent'} className={otherReadAt && message.createdAt && otherReadAt.toMillis() >= message.createdAt.toMillis() ? 'message-read-check' : ''} /></span>}</span>
                              </div>
                            </div>
                          );
                        })}
                        {allMessages.length === 0 && <EmptyState icon={<MessageCircle size={18} />} title="Start the conversation" detail="Messages are visible only to members of this conversation." />}
                        <div ref={messageEndRef} />
                      </div>

                      <form className="message-composer" onSubmit={sendMessage}>
                        <button className="message-icon-action hidden sm:inline-grid" type="button" aria-label="Attachments are not available in text-first chat" title="Attachments are not available yet" onClick={() => showToast('File sharing is not enabled yet.')}><Paperclip size={17} /></button>
                        <textarea value={draft} disabled={!!activeOtherUid && blockedUids.has(activeOtherUid)} maxLength={MAX_MESSAGE_LENGTH} onChange={(event) => updateDraft(event.target.value)} onKeyDown={handleComposerKeyDown} placeholder={activeOtherUid && blockedUids.has(activeOtherUid) ? 'Unblock this student to continue' : 'Write a message'} rows={1} aria-label="Write a message" />
                        <span className="hidden text-[10px] text-content-muted md:block">{draft.length}/{MAX_MESSAGE_LENGTH}</span>
                        <button className="message-send-button" type="submit" disabled={busy || !draft.trim() || (!!activeOtherUid && blockedUids.has(activeOtherUid))} aria-label="Send message">{busy ? <LoaderCircle size={17} className="animate-spin" /> : <Send size={17} />}</button>
                      </form>
                    </>
                  ) : (
                    <EmptyState icon={<MessageCircle size={22} />} title="Your study conversations" detail="Choose a conversation or find a classmate to begin." action={<button className="message-action message-action-primary" type="button" onClick={() => setTab('discover')}><Search size={15} /> Discover students</button>} />
                  )}
                </section>
              </section>
            ) : null}

            {tab === 'discover' && (
              <section className="message-content-panel">
                <div className="message-section-heading"><div><h2>Find students</h2><p>Search by username to connect with another StudiByte student.</p></div><span className="message-private-label"><ShieldCheck size={14} /> Signed-in students</span></div>
                <label className="message-search-field message-discovery-search"><Search size={17} /><input value={studentSearch} onChange={(event) => setStudentSearch(event.target.value)} placeholder="Search username, e.g. @student" aria-label="Search student usernames" autoComplete="off" />{searching && <LoaderCircle size={15} className="animate-spin" />}</label>
                <div className="message-results">
                  {searchResults.map((student) => {
                    const connection = connectionFor(student.uid);
                    return (
                      <div className="message-list-row" key={student.uid}>
                        <StudentLabel profile={student} />
                        <div className="hidden min-w-0 flex-1 sm:block"><p className="truncate text-xs text-content-secondary">{student.biography || 'Ready to study together.'}</p>{student.institutionVisible && student.institution && <p className="mt-1 truncate text-[10px] text-content-muted">{student.institution}</p>}</div>
                        {connection?.status === 'pending' && connection.requestedBy !== uid ? (
                          <div className="flex shrink-0 gap-2"><button className="message-icon-action message-icon-action-accept" aria-label="Accept request" type="button" onClick={() => runAction(() => respondToConnection(connection, 'accepted'), 'You are now connected.')}><Check size={16} /></button><button className="message-icon-action" aria-label="Decline request" type="button" onClick={() => runAction(() => respondToConnection(connection, 'rejected'), 'Request declined.')}><X size={16} /></button></div>
                        ) : renderConnectAction(student)}
                      </div>
                    );
                  })}
                  {studentSearch.trim().length < 2 && <EmptyState icon={<Search size={20} />} title="Search by username" detail="Enter at least two characters to find a student." />}
                  {studentSearch.trim().length >= 2 && !searching && searchResults.length === 0 && <EmptyState icon={<Search size={20} />} title="No students found" detail="Check the spelling or try another username." />}
                </div>
              </section>
            )}

            {tab === 'friends' && (
              <section className="message-content-panel">
                <div className="message-section-heading"><div><h2>Student connects</h2><p>{friendCount === 1 ? '1 classmate' : `${friendCount} classmates`} you have connected with.</p></div><span className="message-private-label"><ShieldCheck size={14} /> Only you can see this list</span></div>
                {friendCount > 0 && (
                  <label className="message-search-field message-discovery-search"><Search size={17} /><input value={friendSearch} onChange={(event) => setFriendSearch(event.target.value)} placeholder="Search your connects" aria-label="Search your connects" autoComplete="off" />{friendSearch && <button type="button" aria-label="Clear search" onClick={() => setFriendSearch('')}><X size={15} /></button>}</label>
                )}
                <div className="message-results">
                  {friends.map((item) => (
                    <div className="message-list-row" key={item.connection.id}>
                      <StudentLabel profile={item.profile} />
                      <div className="hidden min-w-0 flex-1 sm:block"><p className="truncate text-xs text-content-secondary">{item.profile?.biography || 'Ready to study together.'}</p>{item.profile?.institutionVisible && item.profile.institution && <p className="mt-1 truncate text-[10px] text-content-muted">{item.profile.institution}</p>}</div>
                      {blockedUids.has(item.uid)
                        ? <button className="message-action ml-auto" type="button" disabled><Ban size={14} /> Blocked</button>
                        : <button className="message-action message-action-primary ml-auto" type="button" onClick={() => startDirectChat(item.uid)} disabled={busy}><MessageCircle size={15} /> Message</button>}
                    </div>
                  ))}
                  {friendCount === 0 && <EmptyState icon={<Contact size={20} />} title="No connects yet" detail="Find classmates by username and send a connection request." action={<button className="message-action message-action-primary" type="button" onClick={() => setTab('discover')}><Search size={15} /> Find students</button>} />}
                  {friendCount > 0 && friends.length === 0 && <EmptyState icon={<Search size={20} />} title="No matches" detail="Try another name or username." />}
                </div>
              </section>
            )}

            {tab === 'requests' && (
              <section className="message-content-panel">
                <div className="message-section-heading"><div><h2>Connection requests</h2><p>Choose who can start a private conversation with you.</p></div></div>
                <h3 className="message-subheading">Received</h3>
                {incomingRequests.length ? incomingRequests.map((item) => requestCard(item, true)) : <p className="message-empty-line">No new connection requests.</p>}
                <h3 className="message-subheading mt-6">Sent</h3>
                {outgoingRequests.length ? outgoingRequests.map((item) => requestCard(item, false)) : <p className="message-empty-line">No pending requests sent.</p>}
                <h3 className="message-subheading mt-6">Study group invitations</h3>
                {groupInvites.map((invite) => (
                  <div className="message-list-row" key={invite.id}>
                    <span className="message-avatar message-avatar-group"><UsersRound size={20} /></span>
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold text-content-primary">{invite.conversationName}</p><p className="text-xs text-content-muted">Study group invitation</p></div>
                    <div className="flex gap-2"><button className="message-icon-action message-icon-action-accept" aria-label="Accept group invitation" type="button" onClick={() => runAction(() => respondToGroupInvite(invite, true), 'You joined the study group.')}><Check size={16} /></button><button className="message-icon-action" aria-label="Decline group invitation" type="button" onClick={() => runAction(() => respondToGroupInvite(invite, false), 'Invitation declined.')}><X size={16} /></button></div>
                  </div>
                ))}
                {!groupInvites.length && <p className="message-empty-line">No group invitations.</p>}
              </section>
            )}
          </>
        )}

        {error && <div className="message-error" role="alert"><span>{error}</span><button type="button" onClick={() => setError('')} aria-label="Dismiss error"><X size={15} /></button></div>}
        </div>{/* /messages-body */}
      </div>

      {modal === 'profile' && (
        <Modal title={myProfile ? 'Edit student profile' : 'Create your student profile'} onClose={() => setModal(null)}>
          <form className="message-form" onSubmit={saveProfile}>
            <div className="message-avatar-picker">
              <Avatar name={profileDraft.displayName || 'Student'} url={profileDraft.avatarUrl} size="large" />
              <div><button className="message-action" type="button" onClick={() => fileInputRef.current?.click()}><Paperclip size={14} /> Choose photo</button><input ref={fileInputRef} className="hidden" type="file" accept="image/*" onChange={(event) => uploadAvatar(event.target.files?.[0])} /><p className="mt-1 text-[10px] text-content-muted">JPG, PNG, GIF or WebP, up to 5 MB.</p>{profileDraft.avatarUrl && <button className="mt-1 text-[10px] font-semibold text-red-400" type="button" onClick={() => runAction(async () => { await removePublicAvatar(); setProfileDraft((draftValue) => ({ ...draftValue, avatarUrl: '' })); })}>Remove photo</button>}</div>
            </div>
            <label>Username<input value={profileDraft.username} onChange={(event) => setProfileDraft((value) => ({ ...value, username: event.target.value }))} placeholder="e.g. olaoluwa_ade" autoComplete="username" required minLength={3} maxLength={20} pattern="[A-Za-z0-9_]{3,20}" /><small>3-20 letters, numbers, or underscores. Your username is public.</small></label>
            {!isValidUsername(profileDraft.username) && profileDraft.username.length > 0 && <p className="text-[10px] text-amber-400">Use 3-20 letters, numbers, or underscores.</p>}
            <label>Display name<input value={profileDraft.displayName} onChange={(event) => setProfileDraft((value) => ({ ...value, displayName: event.target.value }))} maxLength={60} required /></label>
            <label>Short bio<textarea value={profileDraft.biography} onChange={(event) => setProfileDraft((value) => ({ ...value, biography: event.target.value }))} maxLength={160} rows={3} placeholder="What are you studying?" /></label>
            <label className="message-check-row"><input type="checkbox" checked={profileDraft.institutionVisible} onChange={(event) => setProfileDraft((value) => ({ ...value, institutionVisible: event.target.checked }))} /><span>Show my institution on my public profile</span></label>
            {profileDraft.institutionVisible && <label>Institution<input value={profileDraft.institution} onChange={(event) => setProfileDraft((value) => ({ ...value, institution: event.target.value }))} maxLength={80} /></label>}
            <p className="message-form-note">Your email, matric number, timetable, grades, and course data remain private.</p>
            <div className="flex justify-end gap-2"><button className="message-action" type="button" onClick={() => setModal(null)}>Cancel</button><button className="message-action message-action-primary" type="submit" disabled={busy || !isValidUsername(profileDraft.username)}>{busy && <LoaderCircle size={14} className="animate-spin" />} Save profile</button></div>
          </form>
        </Modal>
      )}

      {modal === 'new-group' && <Modal title="Create a study group" onClose={() => setModal(null)}><form className="message-form" onSubmit={createGroup}><p className="text-xs text-content-secondary">Start with a topic or class. You can invite connected students after the group is created.</p><label>Group name<input value={groupName} onChange={(event) => setGroupName(event.target.value)} maxLength={60} placeholder="e.g. MTH 101 study group" autoFocus required /></label><div className="flex justify-end gap-2"><button className="message-action" type="button" onClick={() => setModal(null)}>Cancel</button><button className="message-action message-action-primary" type="submit" disabled={busy || !groupName.trim()}>{busy && <LoaderCircle size={14} className="animate-spin" />} Create group</button></div></form></Modal>}

      {modal === 'report' && reportTarget && <Modal title={`Report @${reportTarget.username}`} onClose={() => setModal(null)}><form className="message-form" onSubmit={submitReport}><p className="text-xs text-content-secondary">Reports are private and reviewed by the StudiByte team.</p><label>Reason<select value={reportReason} onChange={(event) => setReportReason(event.target.value)}>{reportReasons.map((reason) => <option key={reason}>{reason}</option>)}</select></label><label>Details<textarea value={reportDetails} onChange={(event) => setReportDetails(event.target.value)} maxLength={1000} rows={4} placeholder="Add context that will help us review this report." /></label><div className="flex justify-end gap-2"><button className="message-action" type="button" onClick={() => setModal(null)}>Cancel</button><button className="message-action message-action-danger" type="submit" disabled={busy}>Submit report</button></div></form></Modal>}

      {toast && <div className="message-toast" role="status">{toast}</div>}
    </main>
  );
}

function ClockLabel() {
  return <><Bell size={14} /> Pending</>;
}

function EmptyState({ icon, title, detail, action }: { icon: React.ReactNode; title: string; detail: string; action?: React.ReactNode }) {
  return <div className="message-empty-state"><span className="message-empty-icon">{icon}</span><strong>{title}</strong><p>{detail}</p>{action}</div>;
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return <div className="message-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="message-modal" role="dialog" aria-modal="true" aria-label={title}><header><h2>{title}</h2><button className="message-icon-action" type="button" aria-label="Close dialog" onClick={onClose}><X size={17} /></button></header>{children}</section></div>;
}