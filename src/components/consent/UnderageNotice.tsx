// src/components/consent/UnderageNotice.tsx
// Shown once after a person under 13 was turned away (and their new account removed).
import { useEffect, useState } from 'react';
import { UNDERAGE_NOTICE_KEY, UNDERAGE_NOTICE_EVENT } from '../../services/consent';

export default function UnderageNotice() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const check = () => {
      try { if (window.sessionStorage.getItem(UNDERAGE_NOTICE_KEY)) setOpen(true); } catch { /* ignore */ }
    };
    check();
    window.addEventListener(UNDERAGE_NOTICE_EVENT, check);
    return () => window.removeEventListener(UNDERAGE_NOTICE_EVENT, check);
  }, []);

  if (!open) return null;

  const close = () => {
    try { window.sessionStorage.removeItem(UNDERAGE_NOTICE_KEY); } catch { /* ignore */ }
    setOpen(false);
  };

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center p-6 bg-black/70" role="alertdialog" aria-modal="true" aria-labelledby="underage-title">
      <div className="max-w-sm w-full rounded-2xl bg-dark-900 border border-white/10 p-6 text-center">
        <p id="underage-title" className="text-base font-bold text-white font-display mb-2">You need to be 13 or older</p>
        <p className="text-sm text-dark-400 font-body leading-relaxed mb-5">
          StudiByte is for students aged 13 and over, so we could not create your account.
          We have removed the details you entered. You are welcome to come back when you are 13.
        </p>
        <button type="button" onClick={close}
          className="w-full py-3 rounded-xl bg-green-500 text-dark-950 text-sm font-bold touch-manipulation">
          OK
        </button>
      </div>
    </div>
  );
}
