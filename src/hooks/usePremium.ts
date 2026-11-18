import { useEffect, useState } from 'react';
import { getAuth } from 'firebase/auth';
import { doc, getFirestore, onSnapshot } from 'firebase/firestore';
import { useStore } from './useStore';

export interface PremiumState {
  loading: boolean;
  /** True when the user has an active entitlement, OR when the admin has switched premium enforcement off (free for all). */
  isPremium: boolean;
  premiumUntil: Date | null;
  trialUsed: boolean;
  /** Admin switch: when false the Pay button is hidden and new checkouts are refused. */
  paymentsEnabled: boolean;
  /** Admin switch: when false every premium feature is free for everyone. */
  premiumEnforced: boolean;
}

const INITIAL: PremiumState = {
  loading: true,
  isPremium: false,
  premiumUntil: null,
  trialUsed: false,
  paymentsEnabled: true,
  premiumEnforced: true,
};

/**
 * Live view of entitlements/{uid} plus config/billing. Both are written only
 * by the backend, so this hook is read-only and cannot be spoofed from the
 * client. UI gating is a convenience; the real enforcement lives in the
 * Cloud Functions, the AI gateway and the Storage rules.
 */
export function usePremium(): PremiumState {
  const currentUser = useStore(s => s.currentUser);
  const [state, setState] = useState<PremiumState>(INITIAL);

  useEffect(() => {
    const uid = getAuth().currentUser?.uid;
    if (!currentUser || !uid) {
      setState({ ...INITIAL, loading: false });
      return;
    }

    setState(INITIAL);
    let ent = { ready: false, until: null as Date | null, trialUsed: false };
    let cfg = { ready: false, paymentsEnabled: true, premiumEnforced: true };

    const publish = () => {
      setState({
        loading: !(ent.ready && cfg.ready),
        isPremium: !cfg.premiumEnforced || (!!ent.until && ent.until.getTime() > Date.now()),
        premiumUntil: ent.until,
        trialUsed: ent.trialUsed,
        paymentsEnabled: cfg.paymentsEnabled,
        premiumEnforced: cfg.premiumEnforced,
      });
    };

    const db = getFirestore();
    const unsubEntitlement = onSnapshot(
      doc(db, 'entitlements', uid),
      snap => {
        const data = snap.data();
        ent = { ready: true, until: data?.premiumUntil?.toDate?.() ?? null, trialUsed: data?.trialUsed === true };
        publish();
      },
      err => {
        console.error('[usePremium] entitlements read failed:', err);
        ent = { ready: true, until: null, trialUsed: false };
        publish();
      },
    );
    const unsubConfig = onSnapshot(
      doc(db, 'config', 'billing'),
      snap => {
        const data = snap.data();
        cfg = {
          ready: true,
          paymentsEnabled: data?.paymentsEnabled !== false,
          premiumEnforced: data?.premiumEnforced !== false,
        };
        publish();
      },
      err => {
        console.error('[usePremium] billing config read failed:', err);
        cfg = { ready: true, paymentsEnabled: true, premiumEnforced: true };
        publish();
      },
    );

    return () => { unsubEntitlement(); unsubConfig(); };
  }, [currentUser]);

  return state;
}
