// src/services/cookieConsent.ts
//
// Cookie / local-storage consent state. No React in here so it can be read from
// anywhere (hooks, services, the AdSense loader).
//
// Categories
//   necessary    Always on. Sign-in session, the app's own saved settings and the
//                offline cache. Exempt from consent because the app cannot work
//                without them.
//   analytics    Firebase / Google Analytics. Off until the visitor opts in, and
//                only ever started if a VITE_FIREBASE_MEASUREMENT_ID is configured.
//   advertising  Google AdSense on public pages. Off until the visitor opts in.
//
// The choice is stored on this device only, together with a version number. Bump
// CONSENT_VERSION when the categories or their purposes change, and everyone will
// be asked again.

export const CONSENT_VERSION = 1;
const STORAGE_KEY = 'sb_cookie_consent';
const CHANGE_EVENT = 'sb:cookie-consent-changed';
const OPEN_EVENT = 'sb:open-cookie-settings';

export interface CookieConsent {
  version: number;
  necessary: true;
  analytics: boolean;
  advertising: boolean;
  decidedAt: string; // ISO timestamp
}

function isBrowser(): boolean {
  return typeof window !== 'undefined';
}

/** The saved choice, or null if the visitor has not decided (or it is out of date). */
export function getCookieConsent(): CookieConsent | null {
  if (!isBrowser()) return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CookieConsent> | null;
    if (!parsed || parsed.version !== CONSENT_VERSION) return null;
    return {
      version: CONSENT_VERSION,
      necessary: true,
      analytics: parsed.analytics === true,
      advertising: parsed.advertising === true,
      decidedAt: typeof parsed.decidedAt === 'string' ? parsed.decidedAt : new Date().toISOString(),
    };
  } catch {
    return null; // corrupted or storage blocked: treat as "not decided"
  }
}

export function saveCookieConsent(choice: { analytics: boolean; advertising: boolean }): CookieConsent {
  const consent: CookieConsent = {
    version: CONSENT_VERSION,
    necessary: true,
    analytics: choice.analytics,
    advertising: choice.advertising,
    decidedAt: new Date().toISOString(),
  };
  if (isBrowser()) {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(consent));
    } catch {
      /* storage blocked: the choice still applies for this page view via the event below */
    }
    window.dispatchEvent(new CustomEvent<CookieConsent>(CHANGE_EVENT, { detail: consent }));
  }
  return consent;
}

export const acceptAllCookies = () => saveCookieConsent({ analytics: true, advertising: true });
export const rejectNonEssentialCookies = () => saveCookieConsent({ analytics: false, advertising: false });

export function hasAnalyticsConsent(): boolean {
  return getCookieConsent()?.analytics === true;
}
export function hasAdvertisingConsent(): boolean {
  return getCookieConsent()?.advertising === true;
}

/** Subscribe to consent changes (this tab and other tabs). Returns an unsubscribe function. */
export function onCookieConsentChange(listener: (consent: CookieConsent | null) => void): () => void {
  if (!isBrowser()) return () => undefined;
  const local = () => listener(getCookieConsent());
  const storage = (e: StorageEvent) => { if (e.key === STORAGE_KEY) listener(getCookieConsent()); };
  window.addEventListener(CHANGE_EVENT, local);
  window.addEventListener('storage', storage);
  return () => {
    window.removeEventListener(CHANGE_EVENT, local);
    window.removeEventListener('storage', storage);
  };
}

/** Lets any "Cookie settings" link re-open the preferences panel. */
export function openCookieSettings(): void {
  if (isBrowser()) window.dispatchEvent(new Event(OPEN_EVENT));
}
export function onOpenCookieSettings(listener: () => void): () => void {
  if (!isBrowser()) return () => undefined;
  window.addEventListener(OPEN_EVENT, listener);
  return () => window.removeEventListener(OPEN_EVENT, listener);
}
