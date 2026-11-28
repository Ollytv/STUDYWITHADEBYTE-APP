// src/pages/qr/RepPrint.tsx — printable A4 sheet with today's QR for one course.
import { ChevronLeft, Loader2, Printer } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ROUTES } from '../../routes';
import { tokenToQrText } from '../../services/qrAttendance';
import { useDailyCode } from './useDailyCode';
import { useQrImage } from './useQrImage';
import './qr.css';

const A4_W_PX = 793.7; // 210mm at 96dpi
const A4_H_PX = 1122.5; // 297mm at 96dpi

const longDate = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export default function RepPrint() {
  const { courseId } = useParams<{ courseId: string }>();
  const navigate = useNavigate();
  const { code, error, loading } = useDailyCode(courseId);
  const qrSrc = useQrImage(useMemo(() => (code ? tokenToQrText(code.token) : null), [code?.token])); // eslint-disable-line react-hooks/exhaustive-deps

  // Scale the A4 sheet down to fit narrow screens (preview only; print ignores it).
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const fit = () => setScale(Math.min(1, (window.innerWidth - 32) / A4_W_PX));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  return (
    <div className="qr-print-page min-h-screen bg-dark-950 pb-10">
      <div className="qr-no-print sticky top-0 z-30 backdrop-blur-2xl pt-safe" style={{ background: 'rgba(10,10,15,0.92)' }}>
        <div className="px-4 pt-5 pb-3 flex items-center gap-3">
          <button onClick={() => navigate(-1)} aria-label="Back"
            className="w-9 h-9 rounded-xl flex items-center justify-center bg-white/5 border border-white/10 text-dark-200 touch-manipulation">
            <ChevronLeft size={18} />
          </button>
          <h1 className="flex-1 text-base font-black text-white">Print A4 sheet</h1>
          <button onClick={() => window.print()} disabled={!code || !qrSrc}
            className="px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-1.5 bg-green-500 text-dark-950 disabled:opacity-50 touch-manipulation">
            <Printer size={14} /> Print
          </button>
        </div>
      </div>

      {loading && <div className="qr-no-print py-20 flex justify-center"><Loader2 size={28} className="text-green-400 animate-spin" /></div>}
      {!loading && error && <p role="alert" className="qr-no-print text-sm text-red-400 text-center py-10 px-6">{error}</p>}

      {code && (
        <div className="qr-print-center px-4 pt-4 flex justify-center">
          <div style={{ width: A4_W_PX * scale, height: A4_H_PX * scale }} className="qr-sheet-frame-wrap">
            <div className="qr-sheet-frame" style={{ transform: `scale(${scale})`, width: A4_W_PX, height: A4_H_PX }}>
              <div className="qr-sheet" style={{ boxShadow: '0 8px 40px rgba(0,0,0,0.5)' }}>
                <div className="qr-sheet__brand">StudiByte · Class Attendance</div>
                <h2 className="qr-sheet__title">{code.course.courseCode}</h2>
                <p className="qr-sheet__course">{code.course.courseName}</p>
                <div className="qr-sheet__date">{longDate(code.date)}</div>
                <div className="qr-sheet__qr">
                  {qrSrc && <img src={qrSrc} alt={`Attendance QR code for ${code.course.courseCode}, ${code.date}`} />}
                </div>
                <ol className="qr-sheet__steps">
                  <li>1. Open <strong>StudiByte</strong> and tap <strong>Scan Class QR</strong> on the Home page</li>
                  <li>2. Point your camera at this code</li>
                  <li>3. Wait for your <strong>confirmation receipt</strong></li>
                </ol>
                <p className="qr-sheet__valid">
                  Valid <b>only on {longDate(code.date)}</b>, from <b>{fmt(code.session.opensAt)}</b> to <b>{fmt(code.session.closesAt)}</b>.
                  <br />One check-in per student · one account per phone · do not photograph or forward this code.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function fmt(ms: number) {
  return new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Lagos' });
}
