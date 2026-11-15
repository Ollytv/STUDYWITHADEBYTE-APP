import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronLeft, Crown, Check } from 'lucide-react';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { Button } from '../components/ui/Button';
import { usePremium } from '../hooks/usePremium';
import { ROUTES } from '../routes';

const PRICE_LABEL = '₦999';

const PERKS = [
  'AI Study Assistant',
  'Course Materials uploads',
  'Chat with other students by username',
];

const formatDate = (d: Date) =>
  d.toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });

export default function Premium() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { loading, isPremium, premiumUntil, trialUsed } = usePremium();
  const [busy, setBusy] = useState<'trial' | 'pay' | null>(null);
  const [error, setError] = useState('');

  const returned = params.get('checkout'); // 'success' | 'cancelled' | null

  const run = async (kind: 'trial' | 'pay') => {
    setError('');
    setBusy(kind);
    try {
      const fns = getFunctions();
      if (kind === 'trial') {
        await httpsCallable(fns, 'startTrial')();
        // usePremium() updates live when the entitlement document changes.
        setBusy(null);
      } else {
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

  const canStartTrial = !loading && !trialUsed && !isPremium;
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
          <Button
            fullWidth
            variant={canStartTrial ? 'secondary' : undefined}
            onClick={() => run('pay')}
            disabled={loading || busy !== null}
          >
            {busy === 'pay' ? 'Opening checkout…' : payLabel}
          </Button>
          <p className="text-xs font-body text-dark-500 text-center">
            {PRICE_LABEL} for 30 days. One-time payment, no automatic renewal.
          </p>
        </div>
      </div>
    </div>
  );
}
