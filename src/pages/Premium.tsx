import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, Crown, Check, MailWarning } from 'lucide-react';
import { getApp } from 'firebase/app';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { getAuth, sendEmailVerification } from 'firebase/auth';
import { Button } from '../components/ui/Button';
import { usePremium } from '../hooks/usePremium';
import { ROUTES } from '../routes';

const PRICE_LABEL = '₦999';

// Remembers premiumUntil from before checkout, so we can detect when the payment extended it.
const PREMIUM_BEFORE_KEY = 'premiumUntilBeforeCheckout';

const PERKS = [
  'AI Study Assistant',
  'Course Materials uploads',
  'Chat with other students by username',
];

const formatDate = (d: Date) =>
  d.toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });

export default function Premium() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { loading, isPremium, premiumUntil, trialUsed, paymentsEnabled, premiumEnforced } = usePremium();
  const [busy, setBusy] = useState<'trial' | 'pay' | null>(null);
  const [error, setError] = useState('');

  // Email verification (checkout requires a verified email)
  const [emailVerified, setEmailVerified] = useState<boolean>(
    () => getAuth().currentUser?.emailVerified ?? true
  );
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState('');

  const returned = params.get('checkout'); // 'success' | 'cancelled' | null

  // "Access granted" popup: opens once the webhook has extended premiumUntil
  // beyond what it was before checkout. usePremium() updates live, so this
  // fires by itself as soon as the payment is confirmed.
  const [showGranted, setShowGranted] = useState(false);

  useEffect(() => {
    if (returned !== 'success' || loading || !isPremium || !premiumUntil) return;
    let before = 0;
    try {
      before = Number(sessionStorage.getItem(PREMIUM_BEFORE_KEY) ?? '0') || 0;
    } catch { /* storage unavailable */ }
    if (premiumUntil.getTime() > before) {
      try { sessionStorage.removeItem(PREMIUM_BEFORE_KEY); } catch { /* ignore */ }
      setShowGranted(true);
    }
  }, [returned, loading, isPremium, premiumUntil]);

  const closeGranted = () => {
    setShowGranted(false);
    setParams({}, { replace: true }); // remove ?checkout=success from the URL
  };

  const resendVerification = async () => {
    const user = getAuth().currentUser;
    if (!user) return;
    setVerifyBusy(true);
    setVerifyMsg('');
    try {
      await sendEmailVerification(user);
      setVerifyMsg(`Verification email sent to ${user.email}. Check your inbox and spam folder.`);
    } catch (e) {
      const code = (e as { code?: string })?.code;
      setVerifyMsg(
        code === 'auth/too-many-requests'
          ? 'Too many requests. Wait a few minutes, then try again.'
          : 'Could not send the email. Try again later.'
      );
    } finally {
      setVerifyBusy(false);
    }
  };

  // After the user clicks the link in the email, reload the account and
  // force a fresh token so the server sees email_verified = true.
  const checkVerified = async () => {
    const user = getAuth().currentUser;
    if (!user) return;
    setVerifyBusy(true);
    setVerifyMsg('');
    try {
      await user.reload();
      await user.getIdToken(true);
      if (getAuth().currentUser?.emailVerified) {
        setEmailVerified(true);
        setError('');
      } else {
        setVerifyMsg('Your email is not verified yet. Open the link in the email, then try again.');
      }
    } catch {
      setVerifyMsg('Could not refresh. Sign out and sign back in.');
    } finally {
      setVerifyBusy(false);
    }
  };

  const run = async (kind: 'trial' | 'pay') => {
    setError('');
    setBusy(kind);
    try {
      const fns = getFunctions(getApp(), 'europe-west2'); // same region as the database
      if (kind === 'trial') {
        await httpsCallable(fns, 'startTrial')();
        // usePremium() updates live when the entitlement document changes.
        setBusy(null);
      } else {
        try {
          sessionStorage.setItem(PREMIUM_BEFORE_KEY, String(premiumUntil?.getTime() ?? 0));
        } catch { /* storage unavailable */ }
        const res = await httpsCallable<void, { checkoutUrl: string }>(fns, 'createPremiumCheckout')();
        window.location.assign(res.data.checkoutUrl);
        // Keep the busy state: the browser is navigating away.
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Something went wrong. Try again.';
      setError(message);
      setBusy(null);
    }
  };

  const canStartTrial = !loading && premiumEnforced && !trialUsed && !isPremium;
  const payLabel = isPremium ? `Add 1 month for ${PRICE_LABEL}` : `Pay ${PRICE_LABEL} for 1 month`;

  return (
    <div className="min-h-screen bg-dark-950 pb-24">

      {/* Header */}
      <div className="sticky top-0 z-30 backdrop-blur-2xl" style={{ background: 'rgba(10,10,15,0.92)' }}>
        <div className="px-4 pt-14 pb-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate(ROUTES.app.more)}
              aria-label="Back"
              className="w-9 h-9 rounded-xl bg-dark-800 border border-white/8 flex items-center justify-center text-dark-400 hover:text-white transition-colors"
            >
              <ChevronLeft size={18} />
            </button>
            <div>
              <h1 className="text-2xl font-display font-bold text-white">Premium</h1>
              <p className="text-xs text-dark-400 font-body">Unlock the full StudiByte</p>
            </div>
          </div>
        </div>
      </div>

      <div className="px-4 space-y-4">

        {/* Return-from-checkout notices */}
        {returned === 'success' && (
          <div role="status" className="bg-dark-800 border border-white/5 rounded-2xl p-4">
            <p className="text-sm font-body text-white">
              Payment received. Your access updates as soon as it is confirmed. This can take a minute.
            </p>
          </div>
        )}
        {returned === 'cancelled' && (
          <div role="status" className="bg-dark-800 border border-white/5 rounded-2xl p-4">
            <p className="text-sm font-body text-dark-400">Checkout was cancelled. You have not been charged.</p>
          </div>
        )}

        {/* Verify email notice (shown only while the email is unverified) */}
        {!emailVerified && (
          <motion.div
            role="alert"
            className="bg-dark-800 border border-yellow-400/30 rounded-2xl p-4"
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
          >
            <div className="flex items-start gap-3">
              <MailWarning size={20} className="text-yellow-400 flex-shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-display font-semibold text-white">Verify your email to pay</p>
                <p className="text-xs font-body text-dark-400 mt-1">
                  Open the link we sent to {getAuth().currentUser?.email}, then tap the second button below.
                </p>
              </div>
            </div>
            <div className="space-y-2 mt-3">
              <Button fullWidth variant="secondary" onClick={resendVerification} disabled={verifyBusy}>
                Resend verification email
              </Button>
              <Button fullWidth variant="secondary" onClick={checkVerified} disabled={verifyBusy}>
                I have verified my email
              </Button>
            </div>
            {verifyMsg && (
              <p role="status" className="text-xs font-body text-dark-400 mt-3">{verifyMsg}</p>
            )}
          </motion.div>
        )}

        {/* Status */}
        <motion.div
          className="bg-dark-800 border border-white/5 rounded-2xl p-4 flex items-center gap-3"
          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
        >
          <div className="w-11 h-11 rounded-2xl bg-dark-700 flex items-center justify-center flex-shrink-0">
            <Crown size={20} className={isPremium ? 'text-yellow-400' : 'text-dark-500'} />
          </div>
          <div className="flex-1 min-w-0">
            {loading ? (
              <p className="text-sm font-body text-dark-400">Checking your plan…</p>
            ) : !premiumEnforced ? (
              <>
                <p className="text-sm font-display font-semibold text-white">Premium is free right now</p>
                <p className="text-xs font-body text-dark-400">Every feature is open to all students for a limited time.</p>
              </>
            ) : isPremium && premiumUntil ? (
              <>
                <p className="text-sm font-display font-semibold text-white">Premium is active</p>
                <p className="text-xs font-body text-dark-400">Access until {formatDate(premiumUntil)}</p>
              </>
            ) : (
              <>
                <p className="text-sm font-display font-semibold text-white">Free plan</p>
                <p className="text-xs font-body text-dark-400">
                  {trialUsed ? 'Your free trial has ended.' : 'Try everything free for 7 days.'}
                </p>
              </>
            )}
          </div>
        </motion.div>

        {/* Perks */}
        <motion.div
          className="bg-dark-800 border border-white/5 rounded-2xl p-4"
          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}
        >
          <p className="text-xs font-body text-dark-400 mb-3">What Premium includes</p>
          <ul className="space-y-2.5">
            {PERKS.map(perk => (
              <li key={perk} className="flex items-center gap-3">
                <Check size={16} className="text-green-400 flex-shrink-0" />
                <span className="text-sm font-body text-white">{perk}</span>
              </li>
            ))}
          </ul>
        </motion.div>

        {error && (
          <p role="alert" className="text-sm font-body text-red-400">{error}</p>
        )}

        {/* Actions */}
        <div className="space-y-3 pt-1">
          {canStartTrial && (
            <Button fullWidth onClick={() => run('trial')} disabled={busy !== null}>
              {busy === 'trial' ? 'Starting…' : 'Start 7-day free trial'}
            </Button>
          )}
          {premiumEnforced && paymentsEnabled && (
            <>
              <Button
                fullWidth
                variant={canStartTrial ? 'secondary' : undefined}
                onClick={() => run('pay')}
                disabled={loading || busy !== null || !emailVerified}
              >
                {busy === 'pay' ? 'Opening checkout…' : payLabel}
              </Button>
              <p className="text-xs font-body text-dark-500 text-center">
                {PRICE_LABEL} for 30 days. One-time payment, no automatic renewal.
              </p>
            </>
          )}
          {premiumEnforced && !paymentsEnabled && (
            <p className="text-xs font-body text-dark-400 text-center">
              Payments are paused right now. Please check back soon.
            </p>
          )}
        </div>
      </div>

      {/* Access granted popup */}
      <AnimatePresence>
        {showGranted && (
          <motion.div
            className="fixed inset-0 z-50 flex items-center justify-center px-6"
            style={{ background: 'rgba(0,0,0,0.7)' }}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="granted-title"
              className="w-full max-w-sm bg-dark-800 border border-white/10 rounded-3xl p-6 text-center"
              initial={{ scale: 0.92, y: 12 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0 }}
            >
              <div className="w-14 h-14 mx-auto rounded-2xl bg-dark-700 flex items-center justify-center">
                <Crown size={26} className="text-yellow-400" />
              </div>
              <h2 id="granted-title" className="mt-4 text-xl font-display font-bold text-white">
                Access granted
              </h2>
              <p className="mt-2 text-sm font-body text-dark-400">
                Payment confirmed. Premium is now active
                {premiumUntil ? ` until ${formatDate(premiumUntil)}` : ''}.
              </p>
              <div className="mt-5">
                <Button fullWidth onClick={closeGranted}>Continue</Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
