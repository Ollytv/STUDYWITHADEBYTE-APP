import { useEffect, useState } from 'react';
import { getAuth } from 'firebase/auth';
import { doc, getFirestore, onSnapshot } from 'firebase/firestore';
import { useStore } from './useStore';

export interface PremiumState {
  loading: boolean;
  isPremium: boolean;
  premiumUntil: Date | null;
  trialUsed: boolean;
}

const INITIAL: PremiumState = { loading: true, isPremium: false, premiumUntil: null, trialUsed: false };

/**
 * Live view of entitlements/{uid}. That document is written ONLY by the backend
 * (startTrial / bachsWebhook), so this is read-only and cannot be spoofed from
 * the client. UI gating is a convenience; real enforcement lives in the rules
 * and server functions.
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
    const unsubscribe = onSnapshot(
      doc(getFirestore(), 'entitlements', uid),
      snap => {
        const data = snap.data();
        const until: Date | null = data?.premiumUntil?.toDate?.() ?? null;
        setState({
          loading: false,
          isPremium: !!until && until.getTime() > Date.now(),
          premiumUntil: until,
          trialUsed: data?.trialUsed === true,
        });
      },
      () => setState({ ...INITIAL, loading: false }), // no doc / no access => not premium
    );
    return unsubscribe;
  }, [currentUser]);

  return state;
}
