// functions/__/auth/[[path]].ts
//
// Cloudflare Pages Function. Serves Firebase's sign-in helper pages (/__/auth/*) from
// studibyte.space by forwarding them, unchanged, to the project's firebaseapp.com host.
// Why: Google sign-in by redirect needs the helper pages on the SAME site as the app.
// Browsers that block third-party storage (Safari / iPhone) break it otherwise.
//
// Set VITE_FIREBASE_AUTH_DOMAIN=studibyte.space only AFTER this is deployed and
// https://studibyte.space/__/auth/handler loads (see the setup steps).
const UPSTREAM = 'https://studywithadebyte.firebaseapp.com';

export const onRequest = async ({ request }: { request: Request }): Promise<Response> => {
  const url = new URL(request.url);
  const upstream = new Request(`${UPSTREAM}${url.pathname}${url.search}`, request);
  // 'manual' passes Google's redirects to the browser instead of following them here.
  return fetch(upstream, { redirect: 'manual' });
};
