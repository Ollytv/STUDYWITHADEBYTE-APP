// src/pages/AIAssistant.tsx
import { motion, AnimatePresence } from 'framer-motion';
import {
  ChevronLeft, Send, Plus, Trash2, Bot, User,
  Sparkles, RefreshCw, ChevronDown, MessageSquare,
  Paperclip, X, FileText, AlertCircle,
  BookOpen, HelpCircle, ListChecks, Layers, StickyNote,
} from 'lucide-react';
import {
  useState, useEffect, useRef, useCallback, useMemo,
} from 'react';
import { useStore } from '../hooks/useStore';
import { ChatConversation, ChatMessage, ChatAttachment } from '../types';
import {
  callGemini, loadConversations, saveConversation, deleteConversation,
  createConversation, buildUpdatedConversation,
  makeUserMessage, makeAssistantMessage,
  analyzeAttachment, validateAttachmentFile, fileFingerprint, AttachmentValidationError,
} from '../services/aiChat';
import { MAX_AI_ATTACHMENT_MB, ALLOWED_AI_ATTACHMENT_TYPES } from '../services/materialStorage';
import { generateId } from '../utils/id';
import { useNavigate } from 'react-router-dom';
import { ROUTES } from '../routes';
import { usePremium } from '../hooks/usePremium';
import PremiumGate from '../components/ui/PremiumGate';
import { openExternalUrl } from '../utils/sanitize';

// ── Markdown renderer ─────────────────────────────────────────────────────────
// SECURITY: the output of this function is injected with dangerouslySetInnerHTML,
// and the input is untrusted (AI output can be steered by text hidden inside an
// uploaded PDF or image — "prompt injection"). Every character of the input is
// HTML-escaped FIRST; only then are the markdown patterns turned into tags. The
// tags and attributes are all produced here (static classes only), so no input
// can introduce its own markup, attribute or event handler.
function renderMarkdown(raw: string): string {
  const text = escHtml(raw);
  return text
    .replace(/```(\w*)\n?([\s\S]*?)```/g, (_, lang, code) =>
      `<pre class="ai-code-block"><code class="language-${lang || 'text'}">${code.trim()}</code></pre>`
    )
    .replace(/`([^`]+)`/g, '<code class="ai-inline-code">$1</code>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/(\|.+\|\n?)+/g, (table) => {
      const rows = table.trim().split('\n').filter(r => r.trim());
      const isHeader = (r: string) => /^\|[-| :]+\|$/.test(r.trim());
      let html = '<div class="ai-table-wrap"><table class="ai-table">';
      let inBody = false;
      rows.forEach((row, i) => {
        if (isHeader(row)) { html += '<tbody>'; inBody = true; return; }
        const tag  = (!inBody && i === 0) ? 'th' : 'td';
        const cells = row.split('|').filter((_, ci) => ci > 0 && ci < row.split('|').length - 1);
        html += `<tr>${cells.map(c => `<${tag}>${c.trim()}</${tag}>`).join('')}</tr>`;
      });
      html += inBody ? '</tbody>' : '';
      html += '</table></div>';
      return html;
    })
    .replace(/(?:^[ \t]*[-*] .+(?:\n\s*)?)+/gm, block =>
      `<ul>${block.split('\n').filter(l => l.trim()).map(l => `<li>${l.replace(/^[ \t]*[-*] /, '')}</li>`).join('')}</ul>\n`)
    .replace(/(?:^\d+\. .+(?:\n\s*)?)+/gm, block =>
      `<ol>${block.split('\n').filter(l => l.trim()).map(l => `<li>${l.replace(/^\d+\. /, '')}</li>`).join('')}</ol>\n`)
    .replace(/^### (.+)$/gm, '<h3 class="ai-h3">$1</h3>')
    .replace(/^## (.+)$/gm,  '<h2 class="ai-h2">$1</h2>')
    .replace(/^# (.+)$/gm,   '<h1 class="ai-h1">$1</h1>')
    .replace(/^---$/gm, '<hr class="ai-hr"/>')
    .replace(/\n{2,}/g, '</p><p class="ai-p">')
    .replace(/\n/g, '<br/>');
}

function escHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

// ── Quick actions — shown once a file is staged, before sending ─────────────
const QUICK_ACTIONS: { icon: React.ElementType; label: string; prompt: string }[] = [
  { icon: BookOpen,    label: 'Summarize',        prompt: 'Summarize this document for me.' },
  { icon: HelpCircle,  label: 'Explain',          prompt: 'Explain this in simple terms.' },
  { icon: ListChecks,  label: 'Generate Quiz',    prompt: 'Generate 10 quiz questions from this material.' },
  { icon: Layers,      label: 'Flashcards',       prompt: 'Create flashcards (question/answer pairs) from this material.' },
  { icon: FileText,    label: 'Key Points',       prompt: 'Extract the key points from this material.' },
  { icon: StickyNote,  label: 'Revision Notes',   prompt: 'Create concise revision notes from this material.' },
];

// ── Typing dots animation ─────────────────────────────────────────────────────
function TypingDots() {
  return (
    <div className="flex items-center gap-1 py-1">
      {[0,1,2].map(i => (
        <motion.div key={i} className="w-2 h-2 rounded-full bg-green-400"
          animate={{ opacity: [0.3, 1, 0.3], scale: [0.8, 1.1, 0.8] }}
          transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }}
        />
      ))}
    </div>
  );
}

// ── Attachment chip (shown inside a message bubble) ───────────────────────────
function AttachmentChip({ attachment }: { attachment: ChatAttachment }) {
  return (
    <button
      onClick={() => openExternalUrl(attachment.storageUrl)}
      className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-black/20 border border-white/10 mb-2 max-w-full touch-manipulation hover:bg-black/30 transition-colors"
    >
      {attachment.kind === 'image' ? (
        <img src={attachment.storageUrl} alt={attachment.name} className="w-9 h-9 rounded-lg object-cover flex-shrink-0" />
      ) : (
        <div className="w-9 h-9 rounded-lg bg-red-500/15 border border-red-500/25 flex items-center justify-center flex-shrink-0">
          <FileText size={16} className="text-red-400" />
        </div>
      )}
      <div className="min-w-0 text-left">
        <p className="text-xs font-body font-semibold text-white truncate max-w-[160px]">{attachment.name}</p>
        <p className="text-[10px] text-dark-400 font-body">{formatBytes(attachment.size)}</p>
      </div>
    </button>
  );
}

// ── Message bubble ────────────────────────────────────────────────────────────
function MessageBubble({ msg }: { msg: ChatMessage }) {
  const isUser = msg.role === 'user';
  return (
    <motion.div
      className={`flex gap-3 ${isUser ? 'flex-row-reverse' : 'flex-row'}`}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 300, damping: 28 }}
    >
      <div className={`w-8 h-8 rounded-2xl flex items-center justify-center flex-shrink-0 mt-0.5
        ${isUser
          ? 'bg-green-500/20 border border-green-500/30'
          : 'bg-purple-500/20 border border-purple-500/30'}`}
      >
        {isUser
          ? <User size={14} className="text-green-400" />
          : <Bot  size={14} className="text-purple-400" />}
      </div>
      <div className={`max-w-[88%] min-w-0 rounded-2xl px-4 py-3 text-sm font-body leading-relaxed
        ${isUser
          ? 'bg-green-500/15 border border-green-500/20 text-white rounded-tr-sm'
          : msg.error
          ? 'bg-red-500/10 border border-red-500/20 text-red-300 rounded-tl-sm'
          : 'bg-dark-800 border border-white/8 text-dark-100 rounded-tl-sm ai-message'}`}
      >
        {msg.attachments?.map(a => <AttachmentChip key={a.id} attachment={a} />)}
        {msg.streaming
          ? <TypingDots />
          : isUser
          ? <p className="whitespace-pre-wrap">{msg.content}</p>
          : msg.error
          ? <p className="text-xs text-red-300">{msg.content}</p>
          : <div
              className="ai-content"
              dangerouslySetInnerHTML={{ __html: renderMarkdown(msg.content) }}
            />
        }
      </div>
    </motion.div>
  );
}

// ── Conversation list item ────────────────────────────────────────────────────
function ConvItem({
  conv, active, onSelect, onDelete,
}: {
  conv: ChatConversation;
  active: boolean;
  onSelect: () => void;
  onDelete: () => void;
}) {
  return (
    <motion.div
      className={`flex items-center gap-2 px-3 py-2.5 rounded-xl cursor-pointer group transition-colors
        ${active ? 'bg-green-500/15 border border-green-500/20' : 'hover:bg-white/5'}`}
      onClick={onSelect}
      whileTap={{ scale: 0.97 }}
    >
      <MessageSquare size={13} className={active ? 'text-green-400' : 'text-dark-500'} />
      <p className={`flex-1 text-xs font-body truncate ${active ? 'text-white' : 'text-dark-300'}`}>
        {conv.title}
      </p>
      <button
        onClick={e => { e.stopPropagation(); onDelete(); }}
        className="opacity-0 group-hover:opacity-100 p-1 rounded-lg hover:bg-red-500/10 text-dark-500 hover:text-red-400 transition-all"
      >
        <Trash2 size={11} />
      </button>
    </motion.div>
  );
}

// ── Suggested prompts ─────────────────────────────────────────────────────────
const SUGGESTIONS = [
  '📐 Explain the Pythagorean theorem with examples',
  '⚗️ Summarise the laws of thermodynamics',
  '✍️ Help me outline an essay on climate change',
  '💻 What is Big O notation in simple terms?',
  '📊 How does compound interest work?',
  '🧬 Explain DNA replication step by step',
];

// ── Main component ────────────────────────────────────────────────────────────
function AIAssistantInner() {
  const navigate = useNavigate();

  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeConvId, setActiveConvId]   = useState<string | null>(null);
  const [showSidebar, setShowSidebar]     = useState(false);
  const [input, setInput]                 = useState('');
  const [loading, setLoading]             = useState(false);
  const [retryMsg, setRetryMsg]           = useState<ChatMessage | null>(null);
  const [convLoading, setConvLoading]     = useState(true);
  const [showScrollBtn, setShowScrollBtn] = useState(false);

  // ── Attachment state ──────────────────────────────────────────────────
  const [stagedFile, setStagedFile]           = useState<File | null>(null);
  const [stagedPreviewUrl, setStagedPreviewUrl] = useState<string | null>(null);
  const [attachError, setAttachError]         = useState('');
  const [analyzing, setAnalyzing]             = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const bottomRef  = useRef<HTMLDivElement>(null);
  const inputRef   = useRef<HTMLTextAreaElement>(null);
  const scrollRef  = useRef<HTMLDivElement>(null);

  /**
   * Tracks the AbortController for the in-flight request.
   * Used to cancel if the component unmounts or a new request supersedes it.
   */
  const abortControllerRef = useRef<AbortController | null>(null);

  /**
   * Tracks the conversation ID that owns the current in-flight request.
   * Guards against a slow response landing in the wrong conversation.
   */
  const inflightConvIdRef = useRef<string | null>(null);

  /**
   * Prevents duplicate submissions: true while a fetch is in-flight.
   * Separate from `loading` state to avoid React batching races.
   */
  const isSendingRef = useRef(false);

  // ── Active conversation ──────────────────────────────────────────────────
  const activeConv = useMemo(
    () => conversations.find(c => c.id === activeConvId) ?? null,
    [conversations, activeConvId]
  );

  // ── Load conversations on mount ──────────────────────────────────────────
  useEffect(() => {
    setConvLoading(true);
    loadConversations()
      .then(convs => {
        setConversations(convs);
        if (convs.length > 0) setActiveConvId(convs[0].id);
      })
      .finally(() => setConvLoading(false));
  }, []);

  // ── Cancel in-flight request on unmount ──────────────────────────────────
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  // ── Auto-scroll to bottom on new messages ────────────────────────────────
  const scrollToBottom = useCallback((smooth = true) => {
    bottomRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'instant' });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [activeConv?.messages.length, scrollToBottom]);

  // ── Show scroll button when user scrolls up ──────────────────────────────
  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBtn(distFromBottom > 200);
  };

  // ── Update a conversation in state + Firestore ───────────────────────────
  const upsertConv = useCallback((conv: ChatConversation) => {
    setConversations(prev => {
      const exists = prev.find(c => c.id === conv.id);
      return exists
        ? prev.map(c => c.id === conv.id ? conv : c)
        : [conv, ...prev];
    });
    saveConversation(conv); // fire and forget — non-fatal if it fails
  }, []);

  // ── New conversation ─────────────────────────────────────────────────────
  const handleNewConv = () => {
    const conv = createConversation();
    setConversations(prev => [conv, ...prev]);
    setActiveConvId(conv.id);
    setShowSidebar(false);
    setInput('');
    inputRef.current?.focus();
  };

  // ── Delete conversation ──────────────────────────────────────────────────
  const handleDeleteConv = async (id: string) => {
    setConversations(prev => prev.filter(c => c.id !== id));
    if (activeConvId === id) {
      const remaining = conversations.filter(c => c.id !== id);
      setActiveConvId(remaining.length > 0 ? remaining[0].id : null);
    }
    await deleteConversation(id);
  };

  // ── Send message ─────────────────────────────────────────────────────────
  const handleSend = useCallback(async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    const fileToSend = stagedFile;

    // ── Duplicate / empty guard ──────────────────────────────────────────
    // A message requires text — quick-action chips always supply a prompt,
    // so "attachment with no caption" isn't a supported combination; this
    // keeps buildApiContent's content-is-never-empty assumption intact.
    if (!text || isSendingRef.current) return;

    // Abort any still-running request before starting a new one
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    isSendingRef.current = true;
    setInput('');
    setLoading(true);
    setRetryMsg(null);
    if (fileToSend) {
      handleRemoveStagedFile();
      setAnalyzing(true);
    }

    // ── Resolve / create conversation ────────────────────────────────────
    let conv = activeConv;
    if (!conv) {
      conv = createConversation();
      setConversations(prev => [conv!, ...prev]);
      setActiveConvId(conv.id);
    }

    // Lock the conversation ID for this request to detect stale responses
    const thisConvId = conv.id;
    inflightConvIdRef.current = thisConvId;

    try {
      // ── Attachment path ──────────────────────────────────────────────
      if (fileToSend) {
        // Reuse a prior analysis if the exact same file was already
        // attached earlier in this conversation — skips both the Storage
        // re-upload and the (expensive) vision call entirely.
        const priorAttachment = [...conv.messages].reverse()
          .flatMap(m => m.attachments ?? [])
          .find(a => a.fingerprint === fileFingerprint(fileToSend));

        if (priorAttachment) {
          const userMsg = makeUserMessage(text, [priorAttachment]);
          const withUser: ChatConversation = {
            ...conv,
            title:     conv.messages.length === 0 ? (text.slice(0, 60) + (text.length > 60 ? '…' : '')) : conv.title,
            messages:  [...conv.messages, userMsg],
            updatedAt: new Date().toISOString(),
          };
          upsertConv(withUser);
          setAnalyzing(false);

          const streamingMsg = makeAssistantMessage('', { streaming: true });
          setConversations(prev => prev.map(c => c.id === thisConvId ? { ...withUser, messages: [...withUser.messages, streamingMsg] } : c));

          const replyText = await callGemini(withUser.messages, controller.signal);
          if (inflightConvIdRef.current !== thisConvId) return;

          const assistantMsg = makeAssistantMessage(replyText);
          upsertConv({ ...withUser, messages: [...withUser.messages, assistantMsg] });
          return;
        }

        // New file — one-time vision analysis. This single call both
        // answers the user's message AND extracts reusable context; no
        // separate callGemini round-trip needed for this turn.
        const { attachment, displayReply } = await analyzeAttachment(fileToSend, text, conv.messages, controller.signal);
        if (inflightConvIdRef.current !== thisConvId) return;

        const userMsg = makeUserMessage(text, [attachment]);
        const assistantMsg = makeAssistantMessage(displayReply);
        const withBoth: ChatConversation = {
          ...conv,
          title:     conv.messages.length === 0 ? (text.slice(0, 60) + (text.length > 60 ? '…' : '')) : conv.title,
          messages:  [...conv.messages, userMsg, assistantMsg],
          updatedAt: new Date().toISOString(),
        };
        upsertConv(withBoth);
        setAnalyzing(false);
        return;
      }

      // ── Normal text-only path (unchanged) ─────────────────────────────
      const userMsg = makeUserMessage(text);
      const withUser: ChatConversation = {
        ...conv,
        title:     conv.messages.length === 0
          ? (text.slice(0, 60) + (text.length > 60 ? '…' : ''))
          : conv.title,
        messages:  [...conv.messages, userMsg],
        updatedAt: new Date().toISOString(),
      };
      upsertConv(withUser);

      const streamingMsg = makeAssistantMessage('', { streaming: true });
      setConversations(prev =>
        prev.map(c =>
          c.id === thisConvId
            ? { ...withUser, messages: [...withUser.messages, streamingMsg] }
            : c
        )
      );

      // callGemini handles retries + timeout internally; pass abort signal
      const replyText = await callGemini(withUser.messages, controller.signal);

      // Race-condition guard: discard if the user switched conversations
      if (inflightConvIdRef.current !== thisConvId) return;

      const assistantMsg = makeAssistantMessage(replyText);

      // Replace streaming placeholder with the real reply
      const finalConv: ChatConversation = {
        ...withUser,
        messages: [...withUser.messages, assistantMsg],
      };
      upsertConv(finalConv);

    } catch (err: any) {
      // Ignore cancellation from unmount or superseded requests
      if (err?.message === 'Request was cancelled.' || controller.signal.aborted) {
        return;
      }

      if (import.meta.env.DEV) {
        console.error('[AIAssistant] send failed after all retries:', err);
      }

      // Race-condition guard
      if (inflightConvIdRef.current !== thisConvId) return;

      const userMsgForRetry = makeUserMessage(text);
      const errMsg = makeAssistantMessage(
        err?.message || 'Something went wrong. Please try again.',
        { error: true }
      );
      // Attach the error to whatever conversation state currently exists —
      // read fresh from state rather than a possibly-stale `conv` closure,
      // since the attachment path may have already upserted a user message.
      setConversations(prev => {
        const current = prev.find(c => c.id === thisConvId);
        const base = current ?? conv!;
        const withError: ChatConversation = {
          ...base,
          messages: [...base.messages, errMsg],
        };
        saveConversation(withError);
        return prev.map(c => c.id === thisConvId ? withError : c);
      });
      // Retry only makes sense for text-only failures — an attachment
      // failure has already cleared the staged file, so "retry" would
      // silently resend as plain text and confuse what went wrong.
      if (!fileToSend) setRetryMsg(userMsgForRetry);

    } finally {
      // Always reset loading — even if an exception was swallowed above
      isSendingRef.current = false;
      setLoading(false);
      setAnalyzing(false);

      if (inflightConvIdRef.current === thisConvId) {
        inflightConvIdRef.current = null;
      }
    }
  }, [activeConv, input, stagedFile, upsertConv]);


  // ── Attachment select / remove ────────────────────────────────────────────
  const handleFileSelect = (file: File) => {
    setAttachError('');
    try {
      validateAttachmentFile(file);
    } catch (err: any) {
      setAttachError(err instanceof AttachmentValidationError ? err.message : 'Could not use this file.');
      return;
    }

    // Revoke any previous preview URL before creating a new one
    if (stagedPreviewUrl) URL.revokeObjectURL(stagedPreviewUrl);

    setStagedFile(file);
    setStagedPreviewUrl(file.type.startsWith('image/') ? URL.createObjectURL(file) : null);
  };

  const handleRemoveStagedFile = () => {
    if (stagedPreviewUrl) URL.revokeObjectURL(stagedPreviewUrl);
    setStagedFile(null);
    setStagedPreviewUrl(null);
    setAttachError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Clean up any outstanding object URL on unmount
  useEffect(() => {
    return () => { if (stagedPreviewUrl) URL.revokeObjectURL(stagedPreviewUrl); };
  }, [stagedPreviewUrl]);

  // ── Retry last failed message ────────────────────────────────────────────
  const handleRetry = useCallback(() => {
    if (!retryMsg || !activeConv) return;
    // Strip the error message from the conversation before re-sending
    const withoutError: ChatConversation = {
      ...activeConv,
      messages: activeConv.messages.filter(m => !m.error),
    };
    upsertConv(withoutError);
    handleSend(retryMsg.content);
  }, [retryMsg, activeConv, upsertConv, handleSend]);

  // ── Input auto-resize ────────────────────────────────────────────────────
  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    e.target.style.height = 'auto';
    e.target.style.height = Math.min(e.target.scrollHeight, 140) + 'px';
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const messages = activeConv?.messages ?? [];
  const isEmpty  = messages.length === 0;

  return (
    <div className="fixed inset-0 flex flex-col bg-dark-950 overflow-hidden">

      {/* ── INLINE STYLES for markdown ──────────────────────────────────── */}
      <style>{`
        .ai-content p, .ai-p       { margin: 0.4em 0; line-height: 1.65; }
        .ai-content                { overflow-wrap: anywhere; min-width: 0; }
        .ai-content ul, .ai-content ol { padding-left: 1.4em; margin: 0.5em 0; list-style-position: outside; }
        .ai-content ul             { list-style-type: disc; }
        .ai-content ol             { list-style-type: decimal; }
        .ai-content li             { margin: 0.25em 0; }
        .ai-h1                     { font-size: 1.1em; font-weight: 700; margin: 0.6em 0 0.3em; color: #fff; }
        .ai-h2                     { font-size: 1.05em; font-weight: 700; margin: 0.5em 0 0.25em; color: #e5e7eb; }
        .ai-h3                     { font-size: 0.95em; font-weight: 600; margin: 0.4em 0 0.2em; color: #d1d5db; }
        .ai-hr                     { border: none; border-top: 1px solid rgba(255,255,255,0.1); margin: 0.8em 0; }
        .ai-code-block             { background: rgba(0,0,0,0.4); border: 1px solid rgba(255,255,255,0.08);
                                     border-radius: 10px; padding: 12px 14px; overflow-x: auto;
                                     font-size: 0.78em; font-family: 'Courier New', monospace;
                                     color: #86efac; margin: 0.6em 0; line-height: 1.55; }
        .ai-inline-code            { background: rgba(0,0,0,0.3); border: 1px solid rgba(255,255,255,0.1);
                                     border-radius: 4px; padding: 1px 5px; font-size: 0.82em;
                                     font-family: monospace; color: #86efac; }
        .ai-table-wrap             { overflow-x: auto; margin: 0.6em 0; border-radius: 10px;
                                     border: 1px solid rgba(255,255,255,0.08); }
        .ai-table                  { width: 100%; border-collapse: collapse; font-size: 0.8em; }
        .ai-table th               { background: rgba(255,255,255,0.06); padding: 8px 12px;
                                     text-align: left; font-weight: 600; color: #d1d5db; }
        .ai-table td               { padding: 7px 12px; border-top: 1px solid rgba(255,255,255,0.05);
                                     color: #9ca3af; }
      `}</style>

      {/* ── SIDEBAR (conversation history) ──────────────────────────────── */}
      <AnimatePresence>
        {showSidebar && (
          <>
            <motion.div
              className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setShowSidebar(false)}
            />
            <motion.div
              className="fixed left-0 top-0 bottom-0 z-50 w-72 bg-dark-900 border-r border-white/8 flex flex-col"
              initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 350, damping: 32 }}
            >
              <div className="p-4 border-b border-white/8 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bot size={16} className="text-purple-400" />
                  <span className="text-sm font-display font-bold text-white">Conversations</span>
                </div>
                <button
                  onClick={handleNewConv}
                  className="w-8 h-8 rounded-xl bg-green-500/15 border border-green-500/25 flex items-center justify-center text-green-400"
                >
                  <Plus size={14} />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-1">
                {convLoading && (
                  <p className="text-xs text-dark-500 text-center py-4">Loading…</p>
                )}
                {!convLoading && conversations.length === 0 && (
                  <p className="text-xs text-dark-500 text-center py-4">No conversations yet</p>
                )}
                {conversations.map(conv => (
                  <ConvItem
                    key={conv.id}
                    conv={conv}
                    active={conv.id === activeConvId}
                    onSelect={() => { setActiveConvId(conv.id); setShowSidebar(false); }}
                    onDelete={() => handleDeleteConv(conv.id)}
                  />
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* ── HEADER ──────────────────────────────────────────────────────── */}
      <div
        className="sticky top-0 z-20 flex items-center justify-between px-4 pt-14 pb-3 border-b border-white/5 shrink-0 backdrop-blur-2xl"
        style={{ background: 'rgba(10,10,15,0.92)' }}
      >
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate(ROUTES.app.more)}
            className="w-9 h-9 rounded-xl bg-dark-800 border border-white/8 flex items-center justify-center text-dark-400 hover:text-white transition-colors"
          >
            <ChevronLeft size={18} />
          </button>
          <div>
            <div className="flex items-center gap-1.5">
              <Sparkles size={13} className="text-purple-400" />
              <h1 className="text-base font-display font-bold text-white">AI Study Assistant</h1>
            </div>
            <p className="text-[10px] text-dark-500 font-body">Powered by Gemini</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleNewConv}
            className="w-9 h-9 rounded-xl bg-dark-800 border border-white/8 flex items-center justify-center text-dark-400 hover:text-green-400 transition-colors"
            title="New conversation"
          >
            <Plus size={16} />
          </button>
          <button
            onClick={() => setShowSidebar(true)}
            className="w-9 h-9 rounded-xl bg-dark-800 border border-white/8 flex items-center justify-center text-dark-400 hover:text-white transition-colors"
            title="Conversation history"
          >
            <MessageSquare size={15} />
          </button>
        </div>
      </div>

      {/* ── MESSAGES AREA ───────────────────────────────────────────────── */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-4 py-4 space-y-4"
        style={{ paddingBottom: '140px' }}
      >
        {/* Empty state — suggestions */}
        {isEmpty && (
          <motion.div
            className="flex flex-col items-center justify-center min-h-[50vh] text-center px-4"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <div className="w-16 h-16 rounded-3xl bg-purple-500/15 border border-purple-500/25 flex items-center justify-center mb-4">
              <Bot size={28} className="text-purple-400" />
            </div>
            <h2 className="text-lg font-display font-bold text-white mb-1">StudiByte AI</h2>
            <p className="text-xs text-dark-400 font-body mb-6 max-w-xs">
              Your intelligent academic companion. Ask me anything about your studies.
            </p>
            <div className="w-full max-w-sm space-y-2">
              {SUGGESTIONS.map((s, i) => (
                <motion.button
                  key={i}
                  onClick={() => handleSend(s.slice(2).trim())}
                  className="w-full text-left px-4 py-2.5 rounded-xl bg-dark-800 border border-white/8 text-xs text-dark-300 hover:text-white hover:border-white/15 transition-all font-body"
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.1 + i * 0.06 }}
                  whileTap={{ scale: 0.97 }}
                >
                  {s}
                </motion.button>
              ))}
            </div>
          </motion.div>
        )}

        {/* Messages */}
        {messages.map(msg => (
          <MessageBubble key={msg.id} msg={msg} />
        ))}

        {/* Retry button */}
        {retryMsg && !loading && (
          <motion.div
            className="flex justify-center"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }}
          >
            <button
              onClick={handleRetry}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-dark-800 border border-white/8 text-xs text-dark-400 hover:text-white transition-colors font-body"
            >
              <RefreshCw size={12} /> Retry last message
            </button>
          </motion.div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Scroll to bottom button */}
      <AnimatePresence>
        {showScrollBtn && (
          <motion.button
            className="fixed right-4 z-30 w-9 h-9 rounded-full bg-dark-800 border border-white/10 flex items-center justify-center text-dark-400 hover:text-white shadow-lg"
            style={{ bottom: '100px' }}
            onClick={() => scrollToBottom()}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
          >
            <ChevronDown size={16} />
          </motion.button>
        )}
      </AnimatePresence>

      {/* ── INPUT AREA ──────────────────────────────────────────────────── */}
      <div
        className="fixed bottom-0 left-0 right-0 z-20 px-4 bg-dark-950 border-t border-white/5"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 12px)', paddingTop: '10px' }}
      >
        {/* Staged file preview + quick actions */}
        <AnimatePresence>
          {stagedFile && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden mb-2"
            >
              <div className="flex items-center gap-2.5 p-2.5 rounded-2xl bg-dark-800 border border-white/10 mb-2">
                {stagedPreviewUrl ? (
                  <img src={stagedPreviewUrl} alt={stagedFile.name} className="w-10 h-10 rounded-xl object-cover flex-shrink-0" />
                ) : (
                  <div className="w-10 h-10 rounded-xl bg-red-500/15 border border-red-500/25 flex items-center justify-center flex-shrink-0">
                    <FileText size={18} className="text-red-400" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-body font-semibold text-white truncate">{stagedFile.name}</p>
                  <p className="text-[10px] text-dark-500 font-body">{formatBytes(stagedFile.size)}</p>
                </div>
                <button
                  onClick={handleRemoveStagedFile}
                  disabled={loading || analyzing}
                  className="w-8 h-8 rounded-xl bg-white/5 hover:bg-red-500/15 flex items-center justify-center text-dark-400 hover:text-red-400 transition-colors flex-shrink-0 touch-manipulation disabled:opacity-50"
                >
                  <X size={14} />
                </button>
              </div>

              {/* Quick actions — tapping one sends immediately with this file */}
              <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1" style={{ scrollbarWidth: 'none' }}>
                {QUICK_ACTIONS.map(({ icon: Icon, label, prompt }) => (
                  <button
                    key={label}
                    onClick={() => handleSend(prompt)}
                    disabled={loading || analyzing}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-dark-800 border border-white/8 text-xs text-dark-300 hover:text-white hover:border-purple-500/30 transition-all font-body whitespace-nowrap flex-shrink-0 touch-manipulation disabled:opacity-50"
                  >
                    <Icon size={12} className="text-purple-400" /> {label}
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {attachError && (
          <div className="flex items-center gap-1.5 mb-2 px-1">
            <AlertCircle size={11} className="text-red-400 flex-shrink-0" />
            <p className="text-[10px] text-red-400 font-body">{attachError}</p>
          </div>
        )}

        <div className="flex items-end gap-2 max-w-full">
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            accept={ALLOWED_AI_ATTACHMENT_TYPES.join(',')}
            onChange={e => { const f = e.target.files?.[0]; if (f) handleFileSelect(f); }}
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={loading || analyzing || !!stagedFile}
            title={`Attach an image or PDF (max ${MAX_AI_ATTACHMENT_MB}MB)`}
            className="w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0 bg-dark-800 border border-white/10 text-dark-400 hover:text-white transition-colors disabled:opacity-40 touch-manipulation"
          >
            <Paperclip size={17} />
          </button>

          <div className="flex-1 relative min-w-0">
            <textarea
              ref={inputRef}
              value={input}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              placeholder={stagedFile ? 'Ask about this file…' : 'Ask about your studies…'}
              rows={1}
              disabled={loading || analyzing}
              className="w-full max-w-full bg-dark-800 border border-white/10 rounded-2xl text-white font-body
                         text-sm px-4 py-3 pr-4 resize-none focus:outline-none
                         focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500/40
                         placeholder-dark-500 transition-all duration-200 disabled:opacity-50"
              style={{ boxSizing: 'border-box', minHeight: '48px', maxHeight: '140px' }}
            />
          </div>
          <motion.button
            onClick={() => handleSend()}
            disabled={!input.trim() || loading || analyzing}
            className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0 transition-all
                       disabled:opacity-40 disabled:cursor-not-allowed"
            style={{
              background: !input.trim() || loading || analyzing
                ? 'rgba(255,255,255,0.06)'
                : 'linear-gradient(135deg, #a855f7, #7c3aed)',
              border: '1px solid rgba(168,85,247,0.3)',
            }}
            whileTap={!input.trim() || loading || analyzing ? {} : { scale: 0.92 }}
          >
            {loading || analyzing
              ? <motion.div
                  className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full"
                  animate={{ rotate: 360 }}
                  transition={{ duration: 0.8, repeat: Infinity, ease: 'linear' }}
                />
              : <Send size={16} className="text-white ml-0.5" />
            }
          </motion.button>
        </div>
        <p className="text-[10px] text-dark-600 text-center mt-2 font-body">
          {analyzing ? 'Analyzing attachment…' : 'Shift+Enter for new line · Enter to send'}
        </p>
      </div>
    </div>
  );
}

// Premium gate: hooks of the inner page only run for premium users.
export default function AIAssistant() {
  const { loading, isPremium } = usePremium();
  if (loading) return <div className="min-h-screen bg-dark-950" />;
  if (!isPremium) return <PremiumGate title="AI Study Assistant" />;
  return <AIAssistantInner />;
}
