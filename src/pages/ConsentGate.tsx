// src/pages/ConsentGate.tsx
//
// First screen for a NEW account that has no consent record yet (everyone who signed
// up with Google, and anyone whose sign-up consent write failed). Email sign-ups
// answer the same questions on the sign-up form, so they normally skip this.
import { useState } from 'react';
import { useStore } from '../hooks/useStore';
import ConsentFields, { EMPTY_CONSENT, validateConsent, type ConsentValue, type ConsentResult } from '../components/consent/ConsentFields';
import { recordAccountConsent, removeUnderageAccount } from '../services/consent';

export default function ConsentGate({ uid, onDone }: { uid: string; onDone: () => void }) {
  const { signOut } = useStore();
  const [value, setValue] = useState<ConsentValue>(EMPTY_CONSENT);
  const [errors, setErrors] = useState<ConsentResult['errors']>({});
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState('');

  const submit = async () => {
    if (saving) return;
    setFailure('');
    const result = validateConsent(value);
    setErrors(result.errors);

    if (result.ageBand === 'under13') {
      setSaving(true);
      await removeUnderageAccount(); // signs out; <UnderageNotice /> explains why
      return;
    }
    if (!result.ok || !result.ageBand) return;

    setSaving(true);
    try {
      await recordAccountConsent(uid, { ageBand: result.ageBand, guardianConfirmed: value.guardianConfirmed });
      onDone();
    } catch {
      setFailure('We could not save your answer. Check your connection and try again.');
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-dark-950 flex flex-col px-6 pt-14 pb-8">
      <h1 className="text-2xl font-display font-bold text-white mb-2">One quick thing</h1>
      <p className="text-sm font-body text-dark-400 leading-relaxed mb-6">
        Before you start, we need to check your age and your agreement to our terms.
      </p>

      <ConsentFields value={value} onChange={setValue} errors={errors} idPrefix="gate-consent" />

      {failure && <p className="text-xs text-red-400 font-body mt-4" role="alert">{failure}</p>}

      <div className="flex-1" />

      <button
        type="button"
        onClick={submit}
        disabled={saving}
        className="w-full mt-8 py-4 rounded-2xl bg-green-500 text-dark-950 font-display font-bold text-base disabled:opacity-50 touch-manipulation"
      >
        {saving ? 'Please wait…' : 'Continue'}
      </button>
      <button
        type="button"
        onClick={() => { signOut().catch(() => undefined); }}
        className="mt-4 text-xs text-dark-500 font-body underline self-center touch-manipulation"
      >
        Use a different account
      </button>
    </div>
  );
}
