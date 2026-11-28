// src/pages/qr/RepHome.tsx — Course Rep console: request access, then manage courses.
import { motion } from 'framer-motion';
import { BookOpen, ChevronLeft, ChevronRight, Clock, Hourglass, Loader2, Plus, ShieldCheck, ShieldX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ROUTES } from '../../routes';
import {
  QrCourse, RepStatus, createCourse, describeQrError, requestRepAccess, subscribeMyCourses, subscribeRepStatus,
} from '../../services/qrAttendance';

const inputClass =
  'w-full px-3 py-2.5 rounded-xl bg-dark-900/60 border border-white/10 text-sm text-white placeholder:text-dark-600 focus:outline-none focus:border-green-500/50';
const labelClass = 'block text-[10px] font-bold text-dark-500 uppercase tracking-wider mb-1';
const cardStyle = { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.07)' };

export default function RepHome() {
  const navigate = useNavigate();
  // undefined = still loading, null = never requested
  const [status, setStatus] = useState<RepStatus | null | undefined>(undefined);
  const [courses, setCourses] = useState<QrCourse[]>([]);

  useEffect(() => subscribeRepStatus(setStatus), []);
  useEffect(() => {
    if (status !== 'approved') return;
    return subscribeMyCourses(setCourses);
  }, [status]);

  return (
    <div className="min-h-screen bg-dark-950 pb-10">
      <div className="sticky top-0 z-30 backdrop-blur-2xl pt-safe" style={{ background: 'rgba(10,10,15,0.92)' }}>
        <div className="px-5 pt-5 pb-4 flex items-center gap-3">
          <button onClick={() => navigate(ROUTES.app.qrScan)} aria-label="Back"
            className="w-9 h-9 rounded-xl flex items-center justify-center bg-white/5 border border-white/10 text-dark-200 touch-manipulation">
            <ChevronLeft size={18} />
          </button>
          <div>
            <p className="text-[10px] font-black text-green-400/80 uppercase tracking-widest">QR Attendance</p>
            <h1 className="text-xl font-black text-white leading-tight" style={{ fontFamily: 'Georgia, serif' }}>Course Rep</h1>
          </div>
        </div>
      </div>

      <div className="px-5 pt-5 space-y-4">
        {status === undefined && (
          <div className="py-16 flex justify-center"><Loader2 size={28} className="text-green-400 animate-spin" /></div>
        )}
        {status === null && <RequestAccess />}
        {status === 'pending' && (
          <StatusCard icon={<Hourglass size={26} className="text-yellow-400" />} title="Waiting for approval"
            body="Your course rep request has been sent. You'll get access as soon as an admin approves it — this page updates automatically." />
        )}
        {(status === 'rejected' || status === 'revoked') && (
          <StatusCard icon={<ShieldX size={26} className="text-red-400" />}
            title={status === 'revoked' ? 'Course rep access removed' : 'Request not approved'}
            body="If you think this is a mistake, contact StudiByte support from the Settings page." />
        )}
        {status === 'approved' && (
          <>
            <div className="flex items-center gap-2 text-xs text-green-400 font-bold">
              <ShieldCheck size={14} /> Approved course rep
            </div>
            <NewCourse onCreated={id => navigate(`${ROUTES.app.qrRep}/${id}`)} />
            <div>
              <h2 className="text-[11px] font-black text-dark-400 uppercase tracking-widest mb-2">Your courses</h2>
              {courses.length === 0 ? (
                <p className="text-sm text-dark-500 py-6 text-center rounded-2xl" style={cardStyle}>
                  No courses yet. Add your first course above.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {courses.map((c, i) => (
                    <motion.button key={c.id} onClick={() => navigate(`${ROUTES.app.qrRep}/${c.id}`)}
                      className="w-full rounded-2xl p-4 flex items-center gap-3 text-left touch-manipulation" style={cardStyle}
                      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
                      whileTap={{ scale: 0.98 }}>
                      <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: 'rgba(34,197,94,0.12)' }}>
                        <BookOpen size={18} className="text-green-400" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-white truncate">{c.courseCode} · {c.courseName}</p>
                        <p className="text-[11px] text-dark-500 flex items-center gap-1 mt-0.5">
                          <Clock size={10} /> Default window {c.startTime}–{c.endTime}
                        </p>
                      </div>
                      <ChevronRight size={16} className="text-dark-600 shrink-0" />
                    </motion.button>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function StatusCard({ icon, title, body }: { icon: JSX.Element; title: string; body: string }) {
  return (
    <div className="rounded-2xl p-6 text-center space-y-3" style={cardStyle} role="status">
      <div className="w-14 h-14 mx-auto rounded-full flex items-center justify-center bg-white/5">{icon}</div>
      <h2 className="text-base font-black text-white">{title}</h2>
      <p className="text-sm text-dark-400 leading-relaxed">{body}</p>
    </div>
  );
}

function RequestAccess() {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const send = async () => {
    setBusy(true); setError('');
    try { await requestRepAccess(note); } // status arrives through the live subscription
    catch (e) { setError(describeQrError(e)); }
    finally { setBusy(false); }
  };

  return (
    <div className="rounded-2xl p-5 space-y-4" style={cardStyle}>
      <div>
        <h2 className="text-base font-black text-white">Become a course rep</h2>
        <p className="text-sm text-dark-400 mt-1 leading-relaxed">
          Course reps can show a daily QR code for their class and see who checked in. An admin approves every request.
        </p>
      </div>
      <div>
        <label htmlFor="rep-note" className={labelClass}>Which class are you rep for? (optional)</label>
        <textarea id="rep-note" value={note} onChange={e => setNote(e.target.value)} rows={3} maxLength={300}
          placeholder="e.g. ND2 Computer Science, 2025/2026" className={`${inputClass} resize-none`} />
      </div>
      {error && <p role="alert" className="text-xs font-bold text-red-400">{error}</p>}
      <button onClick={() => void send()} disabled={busy}
        className="w-full py-3 rounded-2xl font-bold text-sm touch-manipulation disabled:opacity-60"
        style={{ background: 'linear-gradient(135deg, #22c55e, #059669)', color: '#000' }}>
        {busy ? 'Sending…' : 'Request course rep access'}
      </button>
    </div>
  );
}

function NewCourse({ onCreated }: { onCreated: (courseId: string) => void }) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [start, setStart] = useState('10:00');
  const [end, setEnd] = useState('12:00');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const valid = code.trim() && name.trim() && start && end && end > start;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) { setError('Fill in every field and make sure the end time is after the start time.'); return; }
    setBusy(true); setError('');
    try {
      const id = await createCourse({ courseCode: code, courseName: name, startTime: start, endTime: end });
      setCode(''); setName(''); setOpen(false);
      onCreated(id);
    } catch (err) { setError(describeQrError(err)); }
    finally { setBusy(false); }
  };

  if (!open) {
    return (
      <button onClick={() => setOpen(true)}
        className="w-full py-3 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 touch-manipulation text-green-300"
        style={{ background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.25)' }}>
        <Plus size={15} /> Add a course
      </button>
    );
  }

  return (
    <form onSubmit={e => void submit(e)} className="rounded-2xl p-5 space-y-3" style={cardStyle}>
      <h2 className="text-sm font-black text-white">New course</h2>
      <div>
        <label htmlFor="c-code" className={labelClass}>Course code</label>
        <input id="c-code" value={code} onChange={e => setCode(e.target.value)} maxLength={20} placeholder="e.g. COM 211"
          autoCapitalize="characters" className={inputClass} />
        <p className="text-[10px] text-dark-600 mt-1">Must match the code students use in their timetable so their tracker updates.</p>
      </div>
      <div>
        <label htmlFor="c-name" className={labelClass}>Course name</label>
        <input id="c-name" value={name} onChange={e => setName(e.target.value)} maxLength={80} placeholder="e.g. Database Design" className={inputClass} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="c-start" className={labelClass}>Class starts</label>
          <input id="c-start" type="time" value={start} onChange={e => setStart(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor="c-end" className={labelClass}>Class ends</label>
          <input id="c-end" type="time" value={end} onChange={e => setEnd(e.target.value)} className={inputClass} />
        </div>
      </div>
      <p className="text-[10px] text-dark-600">Students can check in from 15 minutes before the start until 30 minutes after the end. You can change this per day.</p>
      {error && <p role="alert" className="text-xs font-bold text-red-400">{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={() => { setOpen(false); setError(''); }}
          className="px-4 py-2.5 rounded-xl text-sm font-bold text-dark-300 bg-white/5 border border-white/10">Cancel</button>
        <button type="submit" disabled={busy || !valid}
          className="flex-1 py-2.5 rounded-xl text-sm font-bold bg-green-500 text-dark-950 disabled:opacity-50">
          {busy ? 'Creating…' : 'Create course'}
        </button>
      </div>
    </form>
  );
}
