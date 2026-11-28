// src/pages/qr/QrScan.tsx — student-facing "Scan Class QR" page.
//
// Completely separate from the manual Attendance page. A successful scan is
// recorded by the qrSubmitScan Cloud Function, which also marks the matching
// class "Attended" in the manual tracker (one way only). Afterwards we reload
// the store so the manual page shows the change.
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle, Camera, ChevronLeft, Clock, Keyboard, Loader2, QrCode, ShieldAlert, Smartphone, UserCheck, XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useStore } from '../../hooks/useStore';
import { ROUTES } from '../../routes';
import {
  QrReceipt, QrScanError, ScanFailure, extractToken, submitScan, subscribeRepStatus, RepStatus,
} from '../../services/qrAttendance';
import QrReceiptCard from './QrReceipt';

type Phase = 'idle' | 'scanning' | 'confirm' | 'submitting' | 'success' | 'error';

interface Detector { detect(source: CanvasImageSource): Promise<{ rawValue: string }[]> }
interface DetectorCtor { new (opts: { formats: string[] }): Detector; getSupportedFormats?: () => Promise<string[]> }

const ERROR_ICON: Partial<Record<ScanFailure, JSX.Element>> = {
  expired: <Clock size={26} className="text-yellow-400" />,
  too_early: <Clock size={26} className="text-yellow-400" />,
  outside_window: <Clock size={26} className="text-yellow-400" />,
  closed: <ShieldAlert size={26} className="text-yellow-400" />,
  device_in_use: <Smartphone size={26} className="text-red-400" />,
  duplicate: <UserCheck size={26} className="text-green-400" />,
};

export default function QrScan() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const reloadAttendanceData = useStore(s => s.reloadAttendanceData);

  const [phase, setPhase] = useState<Phase>('idle');
  const [pendingToken, setPendingToken] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<QrReceipt | null>(null);
  const [error, setError] = useState<{ reason: ScanFailure; message: string; receipt?: QrReceipt } | null>(null);
  const [hint, setHint] = useState('');
  const [manualText, setManualText] = useState('');
  const [showManual, setShowManual] = useState(false);
  const [repStatus, setRepStatus] = useState<RepStatus | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const busyRef = useRef(false);
  const aliveRef = useRef(true);

  useEffect(() => subscribeRepStatus(setRepStatus), []);

  const stopCamera = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  useEffect(() => {
    aliveRef.current = true;
    return () => { aliveRef.current = false; stopCamera(); };
  }, [stopCamera]);

  // Opened from the phone's own camera app: the link carries the token.
  useEffect(() => {
    const t = params.get('t');
    if (t) {
      const token = extractToken(t);
      if (token) { setPendingToken(token); setPhase('confirm'); }
      else { setError({ reason: 'invalid', message: 'That is not a StudiByte class QR code.' }); setPhase('error'); }
      setParams({}, { replace: true });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = useCallback(async (token: string) => {
    stopCamera();
    setPhase('submitting');
    try {
      const r = await submitScan(token);
      if (!aliveRef.current) return;
      setReceipt(r);
      setPhase('success');
      // Pull the tracker change the server just made into the store.
      void reloadAttendanceData().catch(() => {});
    } catch (e) {
      if (!aliveRef.current) return;
      const err = e instanceof QrScanError ? e : new QrScanError('unknown', 'Something went wrong. Please try again.');
      setError({ reason: err.reason, message: err.message, receipt: err.receipt });
      setPhase('error');
    }
  }, [reloadAttendanceData, stopCamera]);

  const handleScanned = useCallback((raw: string) => {
    const token = extractToken(raw);
    if (!token) { setHint('That QR code is not a StudiByte class code.'); return false; }
    void submit(token);
    return true;
  }, [submit]);

  const startCamera = useCallback(async () => {
    setError(null); setHint(''); setReceipt(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setShowManual(true);
      setHint('This browser cannot open the camera. Paste the code or link instead.');
      return;
    }
    setPhase('scanning');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false,
      });
      if (!aliveRef.current) { stream.getTracks().forEach(t => t.stop()); return; }
      streamRef.current = stream;
      const video = videoRef.current!;
      video.srcObject = stream;
      await video.play();

      const Ctor = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
      let detector: Detector | null = null;
      if (Ctor) {
        try {
          const formats = (await Ctor.getSupportedFormats?.()) ?? ['qr_code'];
          if (formats.includes('qr_code')) detector = new Ctor({ formats: ['qr_code'] });
        } catch { detector = null; }
      }
      const jsQR = detector ? null : (await import('jsqr')).default;
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      let last = 0;

      const tick = async (now: number) => {
        if (!aliveRef.current || !streamRef.current) return;
        rafRef.current = requestAnimationFrame(tick);
        if (busyRef.current || now - last < 140 || video.readyState < 2 || !video.videoWidth) return;
        last = now;
        busyRef.current = true;
        try {
          let value: string | null = null;
          if (detector) {
            const found = await detector.detect(video);
            value = found[0]?.rawValue ?? null;
          } else if (jsQR && ctx) {
            const scale = Math.min(1, 640 / video.videoWidth);
            canvas.width = Math.round(video.videoWidth * scale);
            canvas.height = Math.round(video.videoHeight * scale);
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            value = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' })?.data ?? null;
          }
          if (value) handleScanned(value);
        } catch { /* a single bad frame — keep scanning */ }
        finally { busyRef.current = false; }
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch (e) {
      stopCamera();
      setPhase('idle');
      setShowManual(true);
      const name = (e as DOMException)?.name;
      setHint(name === 'NotAllowedError'
        ? 'Camera permission was denied. Allow camera access in your browser settings, or paste the code below.'
        : 'Could not open the camera. You can paste the code or link below instead.');
    }
  }, [handleScanned, stopCamera]);

  const reset = () => {
    stopCamera(); setPhase('idle'); setError(null); setReceipt(null); setHint(''); setPendingToken(null); setManualText('');
  };

  return (
    <div className="min-h-screen bg-dark-950 pb-10">
      {/* Header */}
      <div className="sticky top-0 z-30 backdrop-blur-2xl pt-safe" style={{ background: 'rgba(10,10,15,0.92)' }}>
        <div className="px-5 pt-5 pb-4 flex items-center gap-3">
          <button
            onClick={() => navigate(ROUTES.app.root)}
            className="w-9 h-9 rounded-xl flex items-center justify-center bg-white/5 border border-white/10 text-dark-200 touch-manipulation"
            aria-label="Back to home"
          >
            <ChevronLeft size={18} />
          </button>
          <div className="flex-1 min-w-0">
            <p className="text-[10px] font-black text-green-400/80 uppercase tracking-widest">QR Attendance</p>
            <h1 className="text-xl font-black text-white leading-tight" style={{ fontFamily: 'Georgia, serif' }}>Scan Class QR</h1>
          </div>
          <button
            onClick={() => navigate(ROUTES.app.qrRep)}
            className="px-3 py-2 rounded-xl text-xs font-bold touch-manipulation"
            style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#d1d5db' }}
          >
            {repStatus === 'approved' ? 'Course rep' : 'Are you a rep?'}
          </button>
        </div>
      </div>

      <div className="px-5 pt-5 space-y-4">
        <AnimatePresence mode="wait">
          {/* ── Idle / scanning ─────────────────────────────────────────── */}
          {(phase === 'idle' || phase === 'scanning') && (
            <motion.div key="scan" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-4">
              <div
                className="relative rounded-3xl overflow-hidden aspect-square w-full max-w-sm mx-auto"
                style={{ background: '#000', border: '1px solid rgba(34,197,94,0.25)' }}
              >
                <video ref={videoRef} playsInline muted className="absolute inset-0 w-full h-full object-cover" />
                {phase === 'idle' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-8"
                    style={{ background: 'linear-gradient(160deg, #0f1f10, #0a0a0f)' }}>
                    <QrCode size={56} className="text-green-400/70 mb-4" />
                    <p className="text-sm text-dark-300 leading-relaxed">
                      Point your camera at the QR code your course rep is showing for today's class.
                    </p>
                  </div>
                )}
                {phase === 'scanning' && (
                  <>
                    <div className="absolute inset-[14%] rounded-2xl pointer-events-none"
                      style={{ border: '2px solid rgba(34,197,94,0.9)', boxShadow: '0 0 0 9999px rgba(0,0,0,0.35)' }} />
                    <motion.div className="absolute left-[14%] right-[14%] h-0.5 pointer-events-none"
                      style={{ background: 'linear-gradient(90deg, transparent, #4ade80, transparent)' }}
                      initial={{ top: '16%' }} animate={{ top: '82%' }}
                      transition={{ duration: 1.8, repeat: Infinity, repeatType: 'reverse', ease: 'easeInOut' }} />
                  </>
                )}
              </div>

              {hint && (
                <p role="alert" className="text-xs text-yellow-300 text-center leading-relaxed px-2">{hint}</p>
              )}

              {phase === 'idle' ? (
                <button onClick={() => void startCamera()}
                  className="w-full py-3.5 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 touch-manipulation"
                  style={{ background: 'linear-gradient(135deg, #22c55e, #059669)', color: '#000' }}>
                  <Camera size={16} /> Start scanning
                </button>
              ) : (
                <button onClick={reset}
                  className="w-full py-3 rounded-2xl font-bold text-sm touch-manipulation text-dark-200"
                  style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)' }}>
                  Cancel
                </button>
              )}

              <div>
                <button onClick={() => setShowManual(v => !v)}
                  className="mx-auto flex items-center gap-1.5 text-xs font-bold text-dark-400 touch-manipulation">
                  <Keyboard size={13} /> {showManual ? 'Hide' : 'Camera not working? Paste the code'}
                </button>
                {showManual && (
                  <form className="mt-3 flex gap-2"
                    onSubmit={e => { e.preventDefault(); if (!handleScanned(manualText)) return; }}>
                    <input value={manualText} onChange={e => setManualText(e.target.value)}
                      placeholder="Paste the code or link"
                      aria-label="Class QR code or link"
                      autoCapitalize="none" autoCorrect="off" spellCheck={false}
                      className="flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-dark-900/60 border border-white/10 text-sm text-white placeholder:text-dark-600 focus:outline-none focus:border-green-500/50" />
                    <button type="submit" disabled={!manualText.trim()}
                      className="px-4 rounded-xl text-sm font-bold bg-green-500 text-dark-950 disabled:opacity-50">
                      Check in
                    </button>
                  </form>
                )}
              </div>

              <ul className="text-[11px] text-dark-500 leading-relaxed space-y-1 pt-2">
                <li>• Each class QR code works for one day and only while check-in is open.</li>
                <li>• One account per phone for each class session.</li>
                <li>• A successful scan also marks the class “Attended” in your tracker.</li>
              </ul>
            </motion.div>
          )}

          {/* ── Opened from a link: confirm first ───────────────────────── */}
          {phase === 'confirm' && pendingToken && (
            <motion.div key="confirm" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className="rounded-2xl p-6 text-center space-y-4"
              style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)' }}>
              <QrCode size={40} className="text-green-400 mx-auto" />
              <div>
                <h2 className="text-lg font-black text-white">Class QR code detected</h2>
                <p className="text-xs text-dark-400 mt-1">Check yourself in for this class now?</p>
              </div>
              <button onClick={() => void submit(pendingToken)}
                className="w-full py-3.5 rounded-2xl font-bold text-sm touch-manipulation"
                style={{ background: 'linear-gradient(135deg, #22c55e, #059669)', color: '#000' }}>
                Check me in
              </button>
              <button onClick={reset} className="text-xs font-bold text-dark-400 touch-manipulation">Cancel</button>
            </motion.div>
          )}

          {/* ── Submitting ──────────────────────────────────────────────── */}
          {phase === 'submitting' && (
            <motion.div key="submitting" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="py-20 flex flex-col items-center gap-3" role="status" aria-live="polite">
              <Loader2 size={34} className="text-green-400 animate-spin" />
              <p className="text-sm text-dark-300">Verifying your check-in…</p>
            </motion.div>
          )}

          {/* ── Success ─────────────────────────────────────────────────── */}
          {phase === 'success' && receipt && (
            <motion.div key="success" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-4">
              <QrReceiptCard receipt={receipt} />
              <button onClick={() => navigate(ROUTES.app.attendance)}
                className="w-full py-3 rounded-2xl font-bold text-sm touch-manipulation text-green-300"
                style={{ background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.25)' }}>
                View my attendance
              </button>
              <button onClick={() => navigate(ROUTES.app.root)} className="w-full py-2 text-xs font-bold text-dark-400 touch-manipulation">
                Back to home
              </button>
            </motion.div>
          )}

          {/* ── Error ───────────────────────────────────────────────────── */}
          {phase === 'error' && error && (
            <motion.div key="error" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-4">
              {error.reason === 'duplicate' && error.receipt ? (
                <QrReceiptCard receipt={error.receipt} alreadyRecorded />
              ) : (
                <div className="rounded-2xl p-6 text-center space-y-3" role="alert"
                  style={{ background: 'rgba(248,113,113,0.06)', border: '1px solid rgba(248,113,113,0.25)' }}>
                  <div className="w-14 h-14 mx-auto rounded-full flex items-center justify-center bg-white/5">
                    {ERROR_ICON[error.reason] ?? <XCircle size={26} className="text-red-400" />}
                  </div>
                  <h2 className="text-base font-black text-white">Couldn't check you in</h2>
                  <p className="text-sm text-dark-300 leading-relaxed">{error.message}</p>
                  {error.reason === 'device_in_use' && (
                    <p className="text-[11px] text-dark-500 flex items-center justify-center gap-1.5">
                      <AlertTriangle size={11} /> If this is your own phone, tell your course rep to check you in.
                    </p>
                  )}
                </div>
              )}
              <button onClick={() => { reset(); if (error.reason !== 'duplicate') void startCamera(); }}
                className="w-full py-3 rounded-2xl font-bold text-sm touch-manipulation text-dark-100"
                style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)' }}>
                {error.reason === 'duplicate' ? 'Done' : 'Scan again'}
              </button>
              {error.reason === 'duplicate' && (
                <button onClick={() => navigate(ROUTES.app.root)} className="w-full py-2 text-xs font-bold text-dark-400 touch-manipulation">
                  Back to home
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
