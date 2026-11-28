// src/components/ui/UpdateToast.tsx
//
// Surfaces "a new version is available" instead of leaving people silently
// stuck on a stale, service-worker-cached build — which is exactly what
// made the nav-gap fix invisible on an already-installed PWA.
//
// Deliberately NOT a full-screen modal like InstallPrompt: this is a small
// non-blocking corner toast so it can never trip Google's intrusive-
// interstitial checks and never covers page content for a real visitor.
//
// Requires `vite-plugin-pwa` (already a dependency via VitePWA in
// vite.config.js). If TypeScript complains about the `virtual:pwa-register/react`
// import, add this to a .d.ts file (e.g. src/vite-env.d.ts):
//   /// <reference types="vite-plugin-pwa/react" />
//
// Why the Refresh button is written the way it is
// ------------------------------------------------
// Tapping "Refresh" used to call only the plugin's `updateServiceWorker(true)`.
// That silently did nothing in several real situations on an installed phone app:
//   * with `registerType: 'autoUpdate'` the plugin's `updateServiceWorker` is a
//     no-op, and its `needRefresh` flag is never raised at all;
//   * when this toast remounted (it is rendered in three places in App.tsx) the
//     plugin instance the button talked to was not the one that had seen the
//     waiting worker;
//   * if no worker was waiting any more, nothing reloaded the page.
// So the button now (1) shows that it is working and ignores repeat taps,
// (2) messages the waiting worker itself, (3) reloads the moment the new worker
// takes over, and (4) reloads anyway after a short timeout if nothing happened.
// The toast also finds a waiting worker on its own rather than relying only on
// the plugin's flag, so it appears whichever registerType is configured.

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';

const HOUR = 60 * 60 * 1000;
const MIN_RECHECK_GAP = 5 * 60 * 1000; // don't hammer the network when the app is resumed repeatedly
const RELOAD_FALLBACK_MS = 2500; // reload anyway if the worker never reports taking control
const RESET_BUTTON_MS = 6000; // re-enable the button if the reload somehow didn't happen

// One update poller per page load. The toast is mounted from several places in
// App.tsx, so without this guard every remount stacked another timer.
let updatePollStarted = false;
let lastUpdateCheck = 0;

function RefreshIcon({ spinning = false }: { spinning?: boolean }) {
  return (
    <svg
      width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
      className={spinning ? 'animate-spin' : undefined}
    >
      <polyline points="23 4 23 10 17 10" />
      <polyline points="1 20 1 14 7 14" />
      <path d="M3.51 9a9 9 0 0114.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0020.49 15" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

export default function UpdateToast() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      // Poll for an updated service worker — covers users who keep the installed
      // PWA open/backgrounded for long stretches instead of force-quitting.
      if (!registration || updatePollStarted) return;
      updatePollStarted = true;

      const check = () => {
        lastUpdateCheck = Date.now();
        registration.update().catch(() => {});
      };
      setInterval(check, HOUR);

      // A phone freezes timers while the installed app is in the background, so
      // the hourly poll may never fire. Also look for a new version whenever the
      // app comes back to the foreground.
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && Date.now() - lastUpdateCheck > MIN_RECHECK_GAP) check();
      });
    },
  });

  // Find a waiting worker ourselves, so the toast shows whichever registerType
  // is configured (the plugin only raises `needRefresh` in 'prompt' mode).
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.serviceWorker) return;
    let cancelled = false;
    let detach = () => {};

    navigator.serviceWorker.ready.then(reg => {
      if (cancelled) return;
      // `controller` is null on the very first install — that is not an update.
      const check = () => {
        if (reg.waiting && navigator.serviceWorker.controller) setWaiting(true);
      };
      check();

      const onUpdateFound = () => {
        const installing = reg.installing;
        if (!installing) return;
        const onState = () => { if (installing.state === 'installed') check(); };
        installing.addEventListener('statechange', onState);
      };
      reg.addEventListener('updatefound', onUpdateFound);
      detach = () => reg.removeEventListener('updatefound', onUpdateFound);
    }).catch(() => {});

    return () => { cancelled = true; detach(); };
  }, []);

  const [dismissed, setDismissed] = useState(false);
  const [updating, setUpdating] = useState(false);
  const busyRef = useRef(false); // synchronous guard: two quick taps must not run the update twice

  const handleUpdate = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setUpdating(true);

    let reloaded = false;
    const reload = () => {
      if (reloaded) return;
      reloaded = true;
      window.location.reload();
    };

    // (3) Reload the moment the new worker takes over this page.
    navigator.serviceWorker?.addEventListener('controllerchange', reload, { once: true });

    // Give the button back if, for any reason, the page did not reload.
    window.setTimeout(() => {
      busyRef.current = false;
      setUpdating(false);
    }, RESET_BUTTON_MS);

    try {
      // Let the plugin do its part (works in 'prompt' mode)…
      await updateServiceWorker(true);
    } catch {
      /* fall through to the direct message below */
    }

    try {
      // (2) …and tell the waiting worker to activate ourselves, in case the
      // plugin instance behind this button never saw it (toast remounted) or is
      // in 'autoUpdate' mode where it does nothing. The generated worker listens
      // for exactly this message.
      const reg = await navigator.serviceWorker?.getRegistration();
      reg?.waiting?.postMessage({ type: 'SKIP_WAITING' });
    } catch {
      /* ignore — the fallback below still reloads */
    }

    // (4) Nothing was waiting / the worker never reported in: reload anyway so a
    // tap is never a silent no-op. A reload picks up the newest precached build.
    window.setTimeout(reload, RELOAD_FALLBACK_MS);
  }, [updateServiceWorker]);

  const handleDismiss = () => setDismissed(true);

  if ((!needRefresh && !waiting) || dismissed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed left-3 right-3 sm:left-auto sm:right-4 sm:w-80 z-[58] glass rounded-2xl px-4 py-3 shadow-2xl flex items-center gap-3 animate-in fade-in slide-in-from-bottom-4 duration-300"
      style={{
        bottom: 'calc(var(--bottom-nav-height, 0px) + var(--safe-area-bottom, 0px) + 12px)',
      }}
    >
      <span className="flex-shrink-0 w-8 h-8 rounded-full bg-green-500/20 text-green-400 flex items-center justify-center">
        <RefreshIcon spinning={updating} />
      </span>

      <div className="flex-1 min-w-0">
        <p className="text-xs font-semibold text-white leading-tight">
          {updating ? 'Updating…' : 'Update available'}
        </p>
        <p className="text-[11px] text-neutral-400 leading-tight mt-0.5">
          {updating ? 'The app will restart in a moment' : 'Tap to refresh and get the latest version'}
        </p>
      </div>

      <button
        type="button"
        onClick={() => void handleUpdate()}
        disabled={updating}
        aria-busy={updating}
        className="flex-shrink-0 px-3 py-1.5 rounded-lg bg-gradient-to-r from-green-400 to-emerald-500 text-dark-950 text-xs font-semibold hover:opacity-90 active:scale-[0.97] disabled:opacity-60 transition-all no-select touch-manipulation"
      >
        {updating ? 'Updating…' : 'Refresh'}
      </button>

      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss"
        disabled={updating}
        className="flex-shrink-0 w-6 h-6 flex items-center justify-center rounded-full text-neutral-500 hover:text-white hover:bg-white/10 transition-colors no-select touch-manipulation disabled:opacity-40"
      >
        <CloseIcon />
      </button>
    </div>
  );
}
