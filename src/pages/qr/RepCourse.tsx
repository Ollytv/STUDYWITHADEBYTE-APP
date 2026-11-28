// src/pages/qr/RepCourse.tsx — one course: today's QR, session controls, live roster, manual check-in.
import { motion } from 'framer-motion';
import {
  ChevronLeft, Lock, LockOpen, Loader2, Printer, RefreshCw, ShieldAlert, Timer, UserPlus, Users,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ROUTES } from '../../routes';
import {
  BlockedEntry, DailyCode, RosterEntry, describeQrError, manageSession, repCheckIn,
  subscribeBlocked, subscribeRoster, tokenToQrText,
} from '../../services/qrAttendance';
import { STATE_LABEL, sessionState, useDailyCode } from './useDailyCode';
import { useQrImage } from './useQrImage';

const cardStyle = { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' };
const inputClass =
  'w-full px-3 py-2.5 rounded-xl bg-dark-900/60 border border-white/10 text-sm text-white placeholder:text-dark-600 focus:outline-none focus:border-green-500/50';
const fmtTime = (ms: number | null) =>
  ms ? new Date(ms).toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Lagos' }) : '—';
const fmtDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-NG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export default function RepCourse() {
  const { courseId } = useParams<{ courseId: string }>();
  const navigate = useNavigate();
  const { code, setCode, error, loading } = useDailyCode(courseId);

  const [now, setNow] = useState(Date.now());
  const [roster, setRoster] = useState<RosterEntry[]>([]);
  const [blocked, setBlocked] = useState<BlockedEntry[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');

  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 20_000); return () => clearInterval(id); }, []);

  // Live roster for today's session.
  useEffect(() => {
    if (!courseId || !code) return;
    const a = subscribeRoster(courseId, code.date, setRoster);
    const b = subscribeBlocked(courseId, code.date, setBlocked);
    return () => { a(); b(); };
  }, [courseId, code?.date]); // eslint-disable-line react-hooks/exhaustive-deps

  const qrText = useMemo(() => (code ? tokenToQrText(code.token) : null), [code?.token]); // eslint-disable-line react-hooks/exhaustive-deps
  const qrSrc = useQrImage(qrText);
  const state = code ? sessionState(code.session, now) : null;

  const run = async (key: string, fn: () => Promise<DailyCode>) => {
    setBusy(key); setActionError('');
    try { setCode(await fn()); }
    catch (e) { setActionError(describeQrError(e)); }
    finally { setBusy(null); }
  };

  const qrCount = roster.filter(r => r.method === 'qr_verified').length;
  const manualCount = roster.length - qrCount;

  return (
    <div className="min-h-screen bg-dark-950 pb-12">
      <div className="sticky top-0 z-30 backdrop-blur-2xl pt-safe" style={{ background: 'rgba(10,10,15,0.92)' }}>
        <div className="px-5 pt-5 pb-4 flex items-center gap-3">
          <button onClick={() => navigate(ROUTES.app.qrRep)} aria-label="Back"
            className="w-9 h-9 rounded-xl flex items-center justify-center bg-white/5 border border-white/10 text-dark-200 touch-manipulation">
            <ChevronLeft size={18} />
          </button>
          <div className="min-w-0">
            <p className="text-[10px] font-black text-green-400/80 uppercase tracking-widest">Today's class</p>
            <h1 className="text-lg font-black text-white leading-tight truncate" style={{ fontFamily: 'Georgia, serif' }}>
              {code ? `${code.course.courseCode} · ${code.course.courseName}` : 'Course'}
            </h1>
          </div>
        </div>
      </div>

      <div className="px-5 pt-5 space-y-4">
        {loading && <div className="py-16 flex justify-center"><Loader2 size={28} className="text-green-400 animate-spin" /></div>}
        {!loading && error && (
          <p role="alert" className="text-sm text-red-400 text-center py-10">{error}</p>
        )}

        {code && state && (
          <>
            {/* ── QR card ─────────────────────────────────────────────── */}
            <motion.div className="rounded-3xl p-5 text-center space-y-3" style={cardStyle}
              initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold"
                style={{ background: STATE_LABEL[state].bg, color: STATE_LABEL[state].color }}>
                <span className="w-1.5 h-1.5 rounded-full" style={{ background: STATE_LABEL[state].color }} />
                {STATE_LABEL[state].text}
              </div>
              <div className="bg-white rounded-2xl p-3 mx-auto w-full max-w-[280px] aspect-square flex items-center justify-center">
                {qrSrc
                  ? <img src={qrSrc} alt={`QR code for ${code.course.courseCode} on ${code.date}`} className="w-full h-full" />
                  : <Loader2 size={24} className="text-dark-500 animate-spin" />}
              </div>
              <div>
                <p className="text-sm font-bold text-white">{fmtDate(code.date)}</p>
                <p className="text-[11px] text-dark-500 mt-0.5">
                  Students can check in {fmtTime(code.session.opensAt)} – {fmtTime(code.session.closesAt)} · code expires at midnight
                </p>
              </div>
              <button onClick={() => navigate(`${ROUTES.app.qrRep}/${courseId}/print`)}
                className="w-full py-3 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 touch-manipulation"
                style={{ background: 'linear-gradient(135deg, #22c55e, #059669)', color: '#000' }}>
                <Printer size={15} /> Print A4 sheet
              </button>
            </motion.div>

            {/* ── Session controls ────────────────────────────────────── */}
            <div className="rounded-2xl p-4 space-y-3" style={cardStyle}>
              <h2 className="text-[11px] font-black text-dark-400 uppercase tracking-widest">Session</h2>
              <div className="grid grid-cols-2 gap-2">
                {code.session.closed ? (
                  <ControlButton busy={busy === 'reopen'} icon={<LockOpen size={14} />} label="Reopen check-in"
                    onClick={() => void run('reopen', () => manageSession(code.course.id, 'reopen'))} />
                ) : (
                  <ControlButton busy={busy === 'close'} icon={<Lock size={14} />} label="Close check-in" danger
                    onClick={() => void run('close', () => manageSession(code.course.id, 'close'))} />
                )}
                <ControlButton busy={busy === 'regenerate'} icon={<RefreshCw size={14} />} label="New code"
                  onClick={() => {
                    if (window.confirm("Make a new code? Today's printed or shared code will stop working. Students already checked in stay checked in.")) {
                      void run('regenerate', () => manageSession(code.course.id, 'regenerate'));
                    }
                  }} />
              </div>
              <WindowEditor code={code} busy={busy === 'window'}
                onSave={(start, end, def) => run('window', () => manageSession(code.course.id, 'setWindow', { startTime: start, endTime: end, saveAsDefault: def }))} />
              {actionError && <p role="alert" className="text-xs font-bold text-red-400">{actionError}</p>}
            </div>

            {/* ── Live roster ─────────────────────────────────────────── */}
            <div className="rounded-2xl overflow-hidden" style={cardStyle}>
              <div className="px-4 pt-4 pb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users size={14} className="text-green-400" />
                  <h2 className="text-sm font-black text-white">Live roster</h2>
                </div>
                <span className="text-xs font-bold text-green-400">{roster.length} checked in</span>
              </div>
              {roster.length > 0 && (
                <p className="px-4 pb-2 text-[11px] text-dark-500">{qrCount} by QR · {manualCount} by you</p>
              )}
              {roster.length === 0 ? (
                <p className="px-4 pb-5 text-sm text-dark-500">No one has checked in yet. This list updates live.</p>
              ) : (
                <ul className="divide-y divide-white/5" aria-live="polite">
                  {roster.map(r => (
                    <li key={r.uid} className="px-4 py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white truncate">{r.name}</p>
                        <p className="text-[11px] text-dark-500 truncate">
                          {r.matric ? `${r.matric} · ` : ''}{r.receiptId}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs font-mono text-dark-300">{fmtTime(r.checkedInAt)}</p>
                        <p className={`text-[10px] font-bold uppercase tracking-wider ${r.method === 'qr_verified' ? 'text-green-400' : 'text-yellow-400'}`}>
                          {r.method === 'qr_verified' ? 'QR' : 'Manual'}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {blocked.length > 0 && (
              <div className="rounded-2xl p-4 space-y-2" style={{ background: 'rgba(248,113,113,0.06)', border: '1px solid rgba(248,113,113,0.2)' }}>
                <div className="flex items-center gap-2 text-red-300 text-xs font-bold">
                  <ShieldAlert size={14} /> {blocked.length} blocked scan{blocked.length === 1 ? '' : 's'} (second account on one phone)
                </div>
                <ul className="text-xs text-dark-300 space-y-0.5">
                  {blocked.slice(0, 8).map(b => <li key={b.id}>{b.name} · {fmtTime(b.at)}</li>)}
                </ul>
              </div>
            )}

            {/* ── Manual check-in ─────────────────────────────────────── */}
            <ManualCheckIn courseId={code.course.id} />
          </>
        )}
      </div>
    </div>
  );
}

function ControlButton({ icon, label, onClick, busy, danger }: {
  icon: JSX.Element; label: string; onClick: () => void; busy?: boolean; danger?: boolean;
}) {
  return (
    <button onClick={onClick} disabled={busy}
      className="py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 touch-manipulation disabled:opacity-50"
      style={danger
        ? { background: 'rgba(248,113,113,0.1)', border: '1px solid rgba(248,113,113,0.25)', color: '#f87171' }
        : { background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#e5e7eb' }}>
      {busy ? <Loader2 size={14} className="animate-spin" /> : icon} {label}
    </button>
  );
}

function WindowEditor({ code, busy, onSave }: {
  code: DailyCode; busy: boolean; onSave: (start: string, end: string, saveAsDefault: boolean) => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [start, setStart] = useState(code.session.startTime);
  const [end, setEnd] = useState(code.session.endTime);
  const [asDefault, setAsDefault] = useState(false);

  useEffect(() => { setStart(code.session.startTime); setEnd(code.session.endTime); }, [code.session.startTime, code.session.endTime]);

  if (!open) {
    return (
      <button onClick={() => setOpen(true)}
        className="w-full flex items-center justify-center gap-1.5 text-xs font-bold text-dark-300 py-1.5 touch-manipulation">
        <Timer size={13} /> Class time today: {code.session.startTime}–{code.session.endTime} · change
      </button>
    );
  }
  return (
    <div className="space-y-2.5 pt-1">
      <div className="grid grid-cols-2 gap-3">
        <label className="text-[10px] font-bold text-dark-500 uppercase tracking-wider">Starts
          <input type="time" value={start} onChange={e => setStart(e.target.value)} className={`${inputClass} mt-1`} />
        </label>
        <label className="text-[10px] font-bold text-dark-500 uppercase tracking-wider">Ends
          <input type="time" value={end} onChange={e => setEnd(e.target.value)} className={`${inputClass} mt-1`} />
        </label>
      </div>
      <label className="flex items-center gap-2 text-xs text-dark-300">
        <input type="checkbox" checked={asDefault} onChange={e => setAsDefault(e.target.checked)} /> Use this as the default for future days
      </label>
      <div className="flex gap-2">
        <button onClick={() => setOpen(false)} className="px-4 py-2 rounded-xl text-xs font-bold text-dark-300 bg-white/5 border border-white/10">Cancel</button>
        <button disabled={busy || !start || !end || end <= start}
          onClick={() => void onSave(start, end, asDefault).then(() => setOpen(false))}
          className="flex-1 py-2 rounded-xl text-xs font-bold bg-green-500 text-dark-950 disabled:opacity-50">
          {busy ? 'Saving…' : 'Save time'}
        </button>
      </div>
    </div>
  );
}

function ManualCheckIn({ courseId }: { courseId: string }) {
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!value.trim()) return;
    setBusy(true); setMsg(null);
    try {
      const r = await repCheckIn(courseId, value);
      setMsg({ ok: true, text: `${r.name} checked in.` });
      setValue('');
    } catch (err) { setMsg({ ok: false, text: describeQrError(err) }); }
    finally { setBusy(false); }
  };

  return (
    <form onSubmit={e => void submit(e)} className="rounded-2xl p-4 space-y-3" style={cardStyle}>
      <div className="flex items-center gap-2">
        <UserPlus size={14} className="text-green-400" />
        <h2 className="text-sm font-black text-white">Manual check-in</h2>
      </div>
      <p className="text-[11px] text-dark-500 leading-relaxed">
        For a student whose phone can't scan. Enter their StudiByte email or @username. This is recorded as “Manual”, separate from QR check-ins.
      </p>
      <div className="flex gap-2">
        <input value={value} onChange={e => setValue(e.target.value)} placeholder="Email or @username"
          aria-label="Student email or username" autoCapitalize="none" autoCorrect="off" className={inputClass} />
        <button type="submit" disabled={busy || !value.trim()}
          className="px-4 rounded-xl text-sm font-bold bg-green-500 text-dark-950 disabled:opacity-50 shrink-0">
          {busy ? '…' : 'Check in'}
        </button>
      </div>
      {msg && <p role={msg.ok ? 'status' : 'alert'} className={`text-xs font-bold ${msg.ok ? 'text-green-400' : 'text-red-400'}`}>{msg.text}</p>}
    </form>
  );
}
