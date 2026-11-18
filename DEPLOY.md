# StudiByte final bundle: built on YOUR current files

Every file here keeps your changes (payment fixes, email-verification card, "Access granted" popup,
premium notification, Bachs User-Agent fix). Copy each file to the same path in your project.

## What was merged and what changed from your version
| File | Change |
|---|---|
| `firebase-functions/src/premium.ts` | your version + region europe-west2, `amount`/`currency` saved on each order, admin "payments off" switch, 5-checkouts-per-10-minutes limit, return URLs fixed to `/app/premium`, the TEMPORARY debug error removed (students now see a generic message; the real reason stays in the logs) |
| `firebase-functions/src/bachsWebhook.ts` | your version + region europe-west2, the order is marked paid only on the first delivery, notification deep link fixed to `/app/premium` (the app has no `/premium` route) |
| `src/pages/Premium.tsx` | your page + admin switches ("free right now", "payments paused") + functions region |
| `src/hooks/usePremium.ts` | your logging + reads `config/billing` |
| `src/pages/AIAssistant.tsx` | your gated page + mobile layout fix (header under status bar), list rendering, bubble width |
| `src/App.tsx`, `routes.ts`, `pages/More.tsx` | chat (Messages route, unread, presence), admin dashboard route |
| `src/components/layout/BottomNav.tsx`, `bottom-nav.css` | glass nav + black-gap fix + unread dot |
| `src/pages/Dashboard.tsx`, `services/firebase.ts` | only the chat hunks added (Messages button, Realtime Database handle) |
| chat: `Messages.tsx/.css`, `MessagesButton.tsx/.css`, `useMessagesUnread.tsx`, `messaging.ts`, `presence.ts` | new |
| admin: `AdminDashboard.tsx`, `adminTools.ts`, `AdminLogin.tsx`, `NotificationsAdmin.tsx` | new / link to the dashboard |
| `firebase-functions/src/`: `entitlement.ts`, `adminTools.ts`, chat functions, `index.ts` | new; chat gated to premium (starting chats and groups) |
| `functions/api/ai-chat.ts`, `_lib/entitlement.ts`, `_lib/types.ts` | the AI gateway now refuses non-premium users itself |
| `firestore.rules`, `storage.rules` | see "Rules" below |
| `firestore.indexes.json` | your index + 3 chat indexes (chat lists fail without them) |
| `firebase.json`, `database.rules.json` | adds the Realtime Database rules (online status for chat) |

## Rules: IMPORTANT
`firebase.json` deploys the ROOT `storage.rules` and `firestore.rules`.
The root `storage.rules` in your zip was an OLD copy (no AI attachments, 20 MB). The copies in `src/services/` were newer.
This bundle's root rules contain everything (AI attachments, 25 MB, premium-only uploads, chat avatars).
Delete `src/services/storage.rules` and `src/services/firestore.rules` so there is only one source of truth.
Before deploying, open Firebase Console, Firestore and Storage, Rules, and compare with what is live today.

## Delete these (not used)
- `src/services/storage.rules`, `src/services/firestore.rules`
- `src/components/VerifyEmailBanner.tsx` (not referenced; Premium.tsx has its own email check)

## Deploy order
1. Secrets in Secret Manager: `BACHS_API_KEY`, `BACHS_WEBHOOK_SECRET`.
2. `cd firebase-functions && npm run build && cd ..` (must show no errors)
3. `firebase deploy --only firestore:rules,firestore:indexes,storage,functions`
   (allow the Storage to Firestore permission prompt; indexes take a few minutes to build, chat lists work after that)
4. The premium and payment functions MOVED to europe-west2, so the old us-central1 copies stay online. Delete them:
   `firebase functions:delete startTrial createPremiumCheckout bachsWebhook --region us-central1`
5. In Bachs, change the webhook URL to
   `https://europe-west2-studywithadebyte.cloudfunctions.net/bachsWebhook`
6. Deploy the Cloudflare site (the AI premium check).
7. Optional presence: create a Realtime Database in Firebase Console, set `VITE_FIREBASE_DATABASE_URL`, then `firebase deploy --only database`. Without it, chat works but shows no online status.

## Before taking real money
- Create live values: `BACHS_API_KEY` (sk_live_), `BACHS_PRODUCT_ID` (live product), a live webhook endpoint and its own secret.
- Send a real sandbox `collection.succeeded` event so the amount and currency can be checked against the order before granting access (still `TODO(confirm)`).
- Revenue on the dashboard counts each paid order at the checkout price (₦999).
- Rotate the webhook secret you pasted in chat earlier.

## Never put these in a zip or git
`.env`, `firebase-functions/.env*`, `android.keystore`. Your upload contained them. I did not open them.
Confirm they are in `.gitignore`, and keep a private backup of the keystore.

## Checks run
Strict TypeScript on the app, the Firebase functions and the AI gateway, plus a production build: all pass.
Not run: real devices, real Bachs payments, or a deploy.
