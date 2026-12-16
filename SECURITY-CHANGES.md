# Security & compliance pass — what changed and what you still need to do

## Changed in the code
| Area | Change |
|---|---|
| XSS | `AIAssistant.tsx` `renderMarkdown` injected AI/user text as raw HTML (only code blocks were escaped). Everything is now HTML-escaped before markdown is applied. |
| Unsafe links | Saved "link" materials could hold `javascript:`/`data:` URLs. Links are validated (http/https only) on save and on open, and open with `noopener,noreferrer`. |
| AI endpoint | CORS `*` replaced by an allowlist (the app is same-origin, so nothing changes for users). Added `nosniff` + `no-store`, a request-size cap and message-count/size caps. |
| Headers | CSP gained `frame-ancestors 'none'` and `form-action 'self'`; added `X-Permitted-Cross-Domain-Policies`. |
| Passwords | Firebase Auth already hashes passwords (scrypt, server-side) — nothing to re-implement and the app never stores one. Sign-up now also rejects common/simple passwords and ones containing the email name. Sign-in is untouched. |
| Form hygiene | `src/utils/sanitize.ts` strips control/zero-width/bidi-override characters. Applied to sign-up name, saved profile fields and Materials names/notes. |
| Age + consent | Sign-up asks date of birth (not stored), Terms/Privacy agreement, and parent/guardian confirmation for 13–17. Under-13s are blocked. Google sign-ups get the same questions on a first screen (`ConsentGate`). Stored at `users/{uid}/meta/consent` (age group, versions, timestamp). |
| Cookies | Consent banner (accept / reject / customise), `/cookies` policy page, footer + Settings "Cookie settings". AdSense and Firebase Analytics now load only after opt-in. |
| Legal text | Privacy/Terms/FAQ/Settings text corrected (see "Account deletion" below), children section added. |
| Packages | Removed 9 unused: `@google/genai`, `firebase-admin`, `firebase-functions` (root copies only), `idb`, `react-markdown`, `remark-gfm`, `uuid`, `@types/uuid`, `serve`. Lockfile pruned and validated. |
| Config | `wrangler.toml` had unquoted values (invalid TOML) — fixed. `.gitignore` now excludes keystores, APK/AAB, `.env.*`, build output. |

Already good (left alone): Firestore/Storage rules (default-deny, owner-only), signed payment webhook with replay protection, secrets in Secret Manager / Cloudflare secrets, admin allowlist re-checked server-side, per-user rate limits on AI, chat, checkout, squads and QR, debug logging already gated to dev.

## YOU must do these (I cannot do them from code)
1. **Android signing key is in the repo.** `android.keystore`, `app-release-*.apk/.aab/.idsig` are in the zip. If this repo is or ever was public/shared, treat the key as exposed. If you use Play App Signing, ask Play to reset your upload key; otherwise you cannot rotate it, so make the repo private. Then untrack:
   `git rm --cached android.keystore app-release*.apk app-release*.aab app-release*.idsig && git commit -m "Stop tracking signing key and binaries"`
   (Removing from history needs `git filter-repo`; do it if the repo was ever public.) Keep a private backup of the keystore.
2. **Restrict the Firebase web API key** (Google Cloud Console → APIs & Services → Credentials): HTTP referrers = `studibyte.space/*`, `www.studibyte.space/*`, your `*.pages.dev`, plus API restrictions to the Firebase APIs you use. It is public by design, so restriction is its protection.
3. **Firebase Console → Authentication → Settings:** enable *Email enumeration protection* and a *Password policy* (min 8, require letter + number). Add `studibyte.space` to Authorized domains and remove any you don't use.
4. **Cloudflare dashboard → Security → WAF → Rate limiting:** add a rule for `/api/*` (e.g. 60 requests/minute/IP). `/api/news` is public and has no per-IP limit in code.
5. **Consider Firebase App Check** (reCAPTCHA Enterprise / Play Integrity) for Firestore, Storage and callables. Not enabled here because it needs console setup and would block your app until configured.
6. **Deploy order:** `npm install` (refreshes nothing, lock is already consistent), `npm run build`, deploy Cloudflare Pages. No Firebase rules/functions changes are needed for this pass.

## Gaps I found but did NOT change (decisions for you)
- **Account deletion does not exist in the app**, but the Privacy page, FAQ and Settings promised it. I changed the text to what is true (Reset All Data + email request). Google Play and NDPA/GDPR expect a real delete-account feature; it should be a Cloud Function that purges Firestore, Storage and the Auth user. Worth building next.
- **Existing users are not re-asked** for age/consent (forcing it risks locking people out). New accounts only. Consider a one-time prompt for existing users.
- **Under-18 consent is a tick-box**, not verified parental consent. A neutral age screen can be bypassed by lying. Have a Nigerian lawyer confirm what NDPA requires for your audience, and review the new Privacy/Terms/Cookie text; I am not a lawyer.
- **AdSense is currently blocked by your CSP** (`script-src` lacks `pagead2.googlesyndication.com`), so no ads load today. If you want ads, add Google's hosts to the CSP; the consent gating is already in place. For visitors in the EEA/UK Google requires a Google-certified CMP, which my banner is not.
- A browser-side "too young" flag blocks sign-up on that browser only (a typo can lock someone out of sign-up there; they can use another browser).
- `squads` rule lets any member add arbitrary UIDs to `memberUids`; tighten if squads can contain private data.
- Contact emails differ (`studibyte1@outlook.com` vs `support@adebyte.tech`); `Import_original.tsx`, `cleanup.bat`, `purge.json`, `.claude/`, `.agents/` look like leftovers.
- Bachs webhook still has your own `TODO(confirm)` to verify amount/currency before taking real money.
