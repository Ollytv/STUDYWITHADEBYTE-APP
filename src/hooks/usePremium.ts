import { useEffect, useState } from 'react';
import { getAuth } from 'firebase/auth';
import { doc, getFirestore, onSnapshot } from 'firebase/firestore';
import { useStore } from './useStore';

export interface PremiumState {
  loading: boolean;
  isPremium: boolean;
  premiumUntil: Date | null;
  trialUsed: boolean;
  paymentsEnabled: boolean;
  premiumEnforced: boolean;
}

interface EntitlementState {
  loading: boolean;
  isPremium: boolean;
  premiumUntil: Date | null;
  trialUsed: boolean;
}

interface BillingFlags {
  loading: boolean;
  paymentsEnabled: boolean;
  premiumEnforced: boolean;
}

const INITIAL_ENT: EntitlementState = { loading: true, isPremium: false, premiumUntil: null, trialUsed: false };
// Fail open: no paywall and no Pay button if config is missing or unreadable.
const INITIAL_FLAGS: BillingFlags = { loading: true, paymentsEnabled: false, premiumEnforced: false };

/**
 * Live view of entitlements/{uid} (written ONLY by the backend: startTrial /
 * bachsWebhook) plus the global billing switches in config/billing (readable by
 * signed-in users, written only by Cloud Functions). UI gating is a convenience;
 * real enforcement lives in the rules and server functions.
 */
export function usePremium(): PremiumState {
  const currentUser = useStore(s => s.currentUser);
  const [ent, setEnt] = useState<EntitlementState>(INITIAL_ENT);
  const [flags, setFlags] = useState<BillingFlags>(INITIAL_FLAGS);

  useEffect(() => {
    const uid = getAuth().currentUser?.uid;
    if (!currentUser || !uid) {
      setEnt({ ...INITIAL_ENT, loading: false });
      return;
    }

    setEnt(INITIAL_ENT);
    return onSnapshot(
      doc(getFirestore(), 'entitlements', uid),
      snap => {
        const data = snap.data();
        const until: Date | null = data?.premiumUntil?.toDate?.() ?? null;
        setEnt({
          loading: false,
          isPremium: !!until && until.getTime() > Date.now(),
          premiumUntil: until,
          trialUsed: data?.trialUsed === true,
        });
      },
      err => {
        console.error('[usePremium] entitlements read failed:', err);
        setEnt({ ...INITIAL_ENT, loading: false }); // no doc / no access => not premium
      },
    );
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser) {
      setFlags({ ...INITIAL_FLAGS, loading: false });
      return;
    }

    setFlags(INITIAL_FLAGS);
    return onSnapshot(
      doc(getFirestore(), 'config', 'billing'),
      snap => {
        const data = snap.data();
        setFlags({
          loading: false,
          paymentsEnabled: data?.paymentsEnabled !== false, // same default as the server: on unless explicitly false
          premiumEnforced: data?.premiumEnforced !== false, // same default as the server: on unless explicitly false
        });
      },
      err => {
        console.error('[usePremium] billing config read failed:', err);
        setFlags({ ...INITIAL_FLAGS, loading: false });
      },
    );
  }, [currentUser]);

  return {
    loading: ent.loading || flags.loading,
    isPremium: ent.isPremium,
    premiumUntil: ent.premiumUntil,
    trialUsed: ent.trialUsed,
    paymentsEnabled: flags.paymentsEnabled,
    premiumEnforced: flags.premiumEnforced,
  };
}
