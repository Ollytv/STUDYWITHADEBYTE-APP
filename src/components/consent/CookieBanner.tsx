// src/components/consent/CookieBanner.tsx
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  getCookieConsent, saveCookieConsent, acceptAllCookies, rejectNonEssentialCookies,
  onOpenCookieSettings,
} from '../../services/cookieConsent';

function Toggle({
  checked, onChange, disabled, label,
}: { checked: boolean; onChange?: (v: boolean) => void; disabled?: boolean; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange?.(!checked)}
      className={`relative w-11 h-6 rounded-full flex-shrink-0 transition-colors ${checked ? 'bg-green-500' : 'bg-dark-600'} ${disabled ? 'opacity-60' : ''}`}
    >
      <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform ${checked ? 'translate-x-5' : ''}`} />
    </button>
  );
}

export default function CookieBanner() {
  // Never rendered into the static prerendered HTML.
  const prerendering = typeof window !== 'undefined' && (window as unknown as { __PRERENDER__?: boolean }).__PRERENDER__;

  const [visible, setVisible] = useState(false);
  const [customising, setCustomising] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [advertising, setAdvertising] = useState(false);

  useEffect(() => {
    if (prerendering) return;
    const existing = getCookieConsent();
    if (!existing) setVisible(true);
    return onOpenCookieSettings(() => {
      const current = getCookieConsent();
      setAnalytics(current?.analytics ?? false);
      setAdvertising(current?.advertising ?? false);
      setCustomising(true);
      setVisible(true);
    });
  }, [prerendering]);

  if (prerendering || !visible) return null;

  const close = () => { setVisible(false); setCustomising(false); };

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby="cookie-banner-title"
      className="fixed inset-x-0 bottom-0 z-[9999] px-3 pointer-events-none"
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
    >
      <div className="pointer-events-auto mx-auto max-w-lg rounded-2xl border border-white/10 bg-dark-900/95 backdrop-blur-xl p-4 shadow-2xl">
        <p id="cookie-banner-title" className="text-sm font-bold text-white font-display mb-1">
          Your privacy choices
        </p>

        {!customising ? (
          <>
            <p className="text-xs text-dark-400 font-body leading-relaxed mb-3">
              StudiByte uses essential storage to keep you signed in and remember your settings.
              With your permission we would also use analytics and advertising cookies on our public pages.
              You can say no and still use everything. Read our{' '}
              <Link to="/cookies" className="text-green-400 underline" onClick={close}>Cookie Policy</Link>.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => { acceptAllCookies(); close(); }}
                className="flex-1 py-2.5 rounded-xl bg-green-500 text-dark-950 text-xs font-bold touch-manipulation"
              >
                Accept all
              </button>
              <button
                type="button"
                onClick={() => { rejectNonEssentialCookies(); close(); }}
                className="flex-1 py-2.5 rounded-xl bg-dark-700 text-white text-xs font-bold touch-manipulation"
              >
                Reject non-essential
              </button>
              <button
                type="button"
                onClick={() => setCustomising(true)}
                className="flex-1 py-2.5 rounded-xl border border-white/10 text-dark-300 text-xs font-bold touch-manipulation"
              >
                Customise
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="space-y-3 mb-4 max-h-[50vh] overflow-y-auto pr-1">
              <div className="flex items-start gap-3">
                <div className="flex-1">
                  <p className="text-xs font-bold text-white font-body">Essential</p>
                  <p className="text-[11px] text-dark-400 font-body leading-relaxed">
                    Sign-in session, saved settings and offline data. Required for the app to work, so these are always on.
                  </p>
                </div>
                <Toggle checked disabled label="Essential cookies (always on)" />
              </div>
              <div className="flex items-start gap-3">
                <div className="flex-1">
                  <p className="text-xs font-bold text-white font-body">Analytics</p>
                  <p className="text-[11px] text-dark-400 font-body leading-relaxed">
                    Helps us understand which features are used so we can improve them.
                  </p>
                </div>
                <Toggle checked={analytics} onChange={setAnalytics} label="Analytics cookies" />
              </div>
              <div className="flex items-start gap-3">
                <div className="flex-1">
                  <p className="text-xs font-bold text-white font-body">Advertising</p>
                  <p className="text-[11px] text-dark-400 font-body leading-relaxed">
                    Lets Google show ads on our public pages. Never used inside the signed-in app.
                  </p>
                </div>
                <Toggle checked={advertising} onChange={setAdvertising} label="Advertising cookies" />
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => { saveCookieConsent({ analytics, advertising }); close(); }}
                className="flex-1 py-2.5 rounded-xl bg-green-500 text-dark-950 text-xs font-bold touch-manipulation"
              >
                Save choices
              </button>
              <button
                type="button"
                onClick={() => { acceptAllCookies(); close(); }}
                className="flex-1 py-2.5 rounded-xl bg-dark-700 text-white text-xs font-bold touch-manipulation"
              >
                Accept all
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
