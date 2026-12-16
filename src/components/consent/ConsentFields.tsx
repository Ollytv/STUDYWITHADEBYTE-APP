// src/components/consent/ConsentFields.tsx
//
// Date of birth + Terms/Privacy agreement (+ parent/guardian confirmation for 13-17).
// Used on the sign-up form and, for people who signed up with Google, on the first
// screen after sign-in. Pure presentation: the parent owns the state and calls
// validateConsent() before submitting.
import { Link } from 'react-router-dom';
import { ageFromDob, ageBandFor, MIN_AGE, type AgeBand } from '../../services/consent';

export interface ConsentValue {
  dob: string;                 // YYYY-MM-DD, never sent anywhere
  acceptedTerms: boolean;
  guardianConfirmed: boolean;
}

export const EMPTY_CONSENT: ConsentValue = { dob: '', acceptedTerms: false, guardianConfirmed: false };

export interface ConsentResult {
  ok: boolean;
  /** 'under13' means the person may not continue. */
  ageBand: AgeBand | null;
  errors: { dob?: string; terms?: string; guardian?: string };
}

export function validateConsent(v: ConsentValue): ConsentResult {
  const errors: ConsentResult['errors'] = {};
  const age = ageFromDob(v.dob);
  if (age === null) {
    errors.dob = 'Please enter your real date of birth.';
    return { ok: false, ageBand: null, errors };
  }
  const ageBand = ageBandFor(age);
  if (ageBand === 'under13') {
    return { ok: false, ageBand, errors: { dob: `You must be at least ${MIN_AGE} to use StudiByte.` } };
  }
  if (!v.acceptedTerms) errors.terms = 'Please accept the Terms and Privacy Policy to continue.';
  if (ageBand === '13-17' && !v.guardianConfirmed) {
    errors.guardian = 'A parent or guardian must agree before you can continue.';
  }
  return { ok: Object.keys(errors).length === 0, ageBand, errors };
}

function Check({
  checked, onChange, children, error, id,
}: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode; error?: string; id: string }) {
  return (
    <div>
      <label htmlFor={id} className="flex items-start gap-2.5 cursor-pointer">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={e => onChange(e.target.checked)}
          className="mt-0.5 w-4 h-4 flex-shrink-0 accent-green-500"
        />
        <span className="text-xs text-dark-300 font-body leading-relaxed">{children}</span>
      </label>
      {error && <p className="text-[10px] text-red-400 font-body pl-6 mt-1">{error}</p>}
    </div>
  );
}

export default function ConsentFields({
  value, onChange, errors, idPrefix = 'consent',
}: {
  value: ConsentValue;
  onChange: (next: ConsentValue) => void;
  errors?: ConsentResult['errors'];
  idPrefix?: string;
}) {
  const age = ageFromDob(value.dob);
  const band = age === null ? null : ageBandFor(age);
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <label htmlFor={`${idPrefix}-dob`} className="block text-xs font-medium text-dark-400 font-body">
          Date of birth
        </label>
        <input
          id={`${idPrefix}-dob`}
          type="date"
          value={value.dob}
          min="1900-01-01"
          max={today}
          onChange={e => onChange({ ...value, dob: e.target.value })}
          autoComplete="bday"
          className={`w-full bg-dark-800 border rounded-full px-5 py-3.5 text-white text-sm font-body outline-none
            ${errors?.dob ? 'border-red-500/50' : 'border-white/8 focus:border-green-500/40'}`}
        />
        <p className="text-[10px] text-dark-500 font-body pl-1">
          Only used to check your age. We do not save your date of birth.
        </p>
        {errors?.dob && <p className="text-[10px] text-red-400 font-body pl-1">{errors.dob}</p>}
      </div>

      {band === '13-17' && (
        <Check
          id={`${idPrefix}-guardian`}
          checked={value.guardianConfirmed}
          onChange={v => onChange({ ...value, guardianConfirmed: v })}
          error={errors?.guardian}
        >
          I am under 18 and my parent or guardian has read the Terms and Privacy Policy and agrees to me using StudiByte.
        </Check>
      )}

      <Check
        id={`${idPrefix}-terms`}
        checked={value.acceptedTerms}
        onChange={v => onChange({ ...value, acceptedTerms: v })}
        error={errors?.terms}
      >
        I agree to the{' '}
        <Link to="/terms" target="_blank" rel="noopener noreferrer" className="text-green-400 underline">Terms of Service</Link>
        {' '}and have read the{' '}
        <Link to="/privacy" target="_blank" rel="noopener noreferrer" className="text-green-400 underline">Privacy Policy</Link>.
      </Check>
    </div>
  );
}
