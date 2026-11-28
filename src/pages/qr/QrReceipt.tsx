// src/pages/qr/QrReceipt.tsx — confirmation receipt shown after a successful (or already-recorded) check-in.
import { motion } from 'framer-motion';
import { CheckCircle2, Info, ShieldCheck } from 'lucide-react';
import { QrReceipt as Receipt, TRACKER_LABEL } from '../../services/qrAttendance';

const fmtDateTime = (ms: number) =>
  new Date(ms).toLocaleString('en-NG', {
    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Lagos',
  });

interface Props {
  receipt: Receipt;
  /** True when the student scanned again and this is their existing receipt. */
  alreadyRecorded?: boolean;
}

export default function QrReceiptCard({ receipt, alreadyRecorded = false }: Props) {
  const trackerOk = receipt.trackerSync === 'synced' || receipt.trackerSync === 'already_attended';
  const rows: [string, string][] = [
    ['Course', `${receipt.courseCode} — ${receipt.courseName}`],
    ['Student', receipt.studentName || '—'],
    ['Checked in', fmtDateTime(receipt.checkedInAt)],
    ['Method', receipt.method === 'manual_rep' ? 'Marked by course rep' : 'QR verified'],
  ];

  return (
    <motion.div
      className="rounded-2xl overflow-hidden"
      style={{ background: 'linear-gradient(135deg, #0f1f10, #1a2e1a)', border: '1px solid rgba(34,197,94,0.3)' }}
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: 'spring', stiffness: 260, damping: 24 }}
      role="status"
      aria-live="polite"
    >
      <div className="px-5 pt-6 pb-4 text-center">
        <motion.div
          className="w-16 h-16 mx-auto rounded-full flex items-center justify-center mb-3"
          style={{ background: 'rgba(34,197,94,0.15)', border: '1px solid rgba(34,197,94,0.4)' }}
          initial={{ scale: 0 }} animate={{ scale: 1 }}
          transition={{ delay: 0.1, type: 'spring', stiffness: 300, damping: 18 }}
        >
          <CheckCircle2 size={34} className="text-green-400" />
        </motion.div>
        <h2 className="text-xl font-black text-white" style={{ fontFamily: 'Georgia, serif' }}>
          {alreadyRecorded ? 'Already checked in' : "You're checked in"}
        </h2>
        <p className="text-xs text-green-400/80 mt-1 font-semibold uppercase tracking-widest">Attendance receipt</p>
      </div>

      <dl className="px-5 pb-4 space-y-2.5">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-start justify-between gap-4">
            <dt className="text-[11px] font-bold text-dark-400 uppercase tracking-wider shrink-0">{label}</dt>
            <dd className="text-sm text-white text-right break-words min-w-0">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="mx-5 mb-4 rounded-xl px-4 py-3 text-center" style={{ background: 'rgba(0,0,0,0.3)', border: '1px dashed rgba(34,197,94,0.35)' }}>
        <p className="text-[10px] font-bold text-dark-400 uppercase tracking-widest">Receipt ID</p>
        <p className="text-lg font-mono font-black text-green-300 tracking-widest mt-0.5">{receipt.receiptId}</p>
      </div>

      <div className="px-5 pb-5">
        <div
          className="flex items-start gap-2 rounded-xl px-3 py-2.5"
          style={trackerOk
            ? { background: 'rgba(34,197,94,0.08)', border: '1px solid rgba(34,197,94,0.2)' }
            : { background: 'rgba(251,191,36,0.08)', border: '1px solid rgba(251,191,36,0.25)' }}
        >
          {trackerOk
            ? <ShieldCheck size={14} className="text-green-400 mt-0.5 shrink-0" />
            : <Info size={14} className="text-yellow-400 mt-0.5 shrink-0" />}
          <p className={`text-xs leading-relaxed ${trackerOk ? 'text-green-200' : 'text-yellow-200'}`}>
            {TRACKER_LABEL[receipt.trackerSync] ?? TRACKER_LABEL.pending}
          </p>
        </div>
      </div>
    </motion.div>
  );
}
