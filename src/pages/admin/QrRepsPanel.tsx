// src/pages/admin/QrRepsPanel.tsx — approve / reject / revoke course reps for QR attendance.
// UI only: the real check is requireAdmin() in firebase-functions/src/qrReps.ts.
import { useCallback, useEffect, useState } from 'react';
import { Check, QrCode, RefreshCw, X } from 'lucide-react';
import { describeAdminError } from '../../services/adminTools';
import { QrRepRow, listQrReps, setQrRep } from '../../services/qrAdmin';

const cardClass = 'p-4 rounded-2xl bg-dark-900/40 border border-white/5';
const inputClass =
  'w-full px-3 py-2.5 rounded-xl bg-dark-900/60 border border-white/10 text-sm text-white placeholder:text-dark-600 focus:outline-none focus:border-green-500/50';
const btnClass = 'px-3 py-2 rounded-xl text-xs font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed';
const fmtDate = (ms: number | null) =>
  ms ? new Date(ms).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

export default function QrRepsPanel() {
  const [pending, setPending] = useState<QrRepRow[]>([]);
  const [approved, setApproved] = useState<QrRepRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await listQrReps();
      setPending(r.pending); setApproved(r.approved);
    } catch (e) {
      setNotice({ type: 'error', message: describeAdminError(e) });
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const act = async (
    key: string,
    target: { uid?: string; query?: string },
    status: 'approved' | 'rejected' | 'revoked',
    done: string,
  ) => {
    setBusy(key); setNotice(null);
    try {
      await setQrRep(target, status);
      setNotice({ type: 'success', message: done });
      if (target.query) setQuery('');
      await load();
    } catch (e) {
      setNotice({ type: 'error', message: describeAdminError(e) });
    } finally { setBusy(null); }
  };

  return (
    <section className={`${cardClass} space-y-4`} aria-labelledby="qrreps-heading">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <QrCode size={14} className="text-green-400" />
          <h2 id="qrreps-heading" className="text-sm font-black text-white">Course reps (QR attendance)</h2>
        </div>
        <button onClick={() => void load()} disabled={loading} aria-label="Refresh course reps"
          className="p-2 rounded-lg text-dark-400 hover:text-white disabled:opacity-50">
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {notice && (
        <p role={notice.type === 'error' ? 'alert' : 'status'}
          className={`text-xs font-bold ${notice.type === 'error' ? 'text-red-400' : 'text-green-400'}`}>
          {notice.message}
        </p>
      )}

      {/* Approve directly, without waiting for a request */}
      <div className="flex gap-2">
        <input className={inputClass} value={query} onChange={e => setQuery(e.target.value)}
          placeholder="Approve by email, @username or user id" aria-label="Student to approve as course rep"
          autoCapitalize="none" autoCorrect="off" />
        <button disabled={busy !== null || !query.trim()} className={`${btnClass} bg-green-500 text-dark-950 shrink-0`}
          onClick={() => void act('direct', { query: query.trim() }, 'approved', 'Approved as course rep.')}>
          Approve
        </button>
      </div>

      <div>
        <h3 className="text-[10px] font-bold text-dark-500 uppercase tracking-wider mb-2">
          Pending requests ({pending.length})
        </h3>
        {pending.length === 0 ? (
          <p className="text-xs text-dark-500">No pending requests.</p>
        ) : (
          <ul className="divide-y divide-white/5">
            {pending.map(r => (
              <li key={r.uid} className="py-3 space-y-2">
                <RepInfo r={r} />
                <div className="flex gap-2">
                  <button disabled={busy !== null} className={`${btnClass} bg-green-500 text-dark-950 flex items-center gap-1`}
                    onClick={() => void act(`a-${r.uid}`, { uid: r.uid }, 'approved', `Approved ${r.name}.`)}>
                    <Check size={12} /> Approve
                  </button>
                  <button disabled={busy !== null} className={`${btnClass} bg-red-500/15 text-red-400 border border-red-500/30 flex items-center gap-1`}
                    onClick={() => void act(`r-${r.uid}`, { uid: r.uid }, 'rejected', `Rejected ${r.name}.`)}>
                    <X size={12} /> Reject
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div>
        <h3 className="text-[10px] font-bold text-dark-500 uppercase tracking-wider mb-2">
          Approved reps ({approved.length})
        </h3>
        {approved.length === 0 ? (
          <p className="text-xs text-dark-500">No approved reps yet.</p>
        ) : (
          <ul className="divide-y divide-white/5">
            {approved.map(r => (
              <li key={r.uid} className="py-3 flex items-start justify-between gap-3">
                <RepInfo r={r} />
                <button disabled={busy !== null}
                  className={`${btnClass} bg-red-500/15 text-red-400 border border-red-500/30 shrink-0`}
                  onClick={() => {
                    if (window.confirm(`Remove course rep access for ${r.name}?`)) {
                      void act(`v-${r.uid}`, { uid: r.uid }, 'revoked', `Removed ${r.name}'s rep access.`);
                    }
                  }}>
                  Revoke
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function RepInfo({ r }: { r: QrRepRow }) {
  return (
    <div className="min-w-0">
      <p className="text-sm font-bold text-white break-words">{r.name}</p>
      <p className="text-[11px] text-dark-500 break-all">{r.email ?? 'No email'}{r.department ? ` · ${r.department}` : ''}</p>
      {r.note && <p className="text-[11px] text-dark-300 mt-1 break-words">“{r.note}”</p>}
      {r.requestedAt && <p className="text-[10px] text-dark-600 mt-0.5">Requested {fmtDate(r.requestedAt)}</p>}
    </div>
  );
}
