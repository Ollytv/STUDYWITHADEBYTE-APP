// src/utils/sanitize.ts
//
// Small, dependency-free input hygiene helpers.
//
// React already escapes text it renders, so this is NOT an HTML sanitiser and must
// never be used as one. Its job is to keep stored data clean:
//   - strip control characters, zero-width and bidi-override characters (used for
//     spoofing names / hiding text),
//   - normalise whitespace,
//   - enforce length limits,
//   - allow only http(s) URLs where a link is expected.
//
// Call these when a form is SUBMITTED (not on every keystroke — trimming while
// the user is typing makes it impossible to type a space).

// C0/C1 controls except tab/newline/carriage-return, zero-width chars,
// and Unicode bidirectional overrides/isolates.
// eslint-disable-next-line no-control-regex
const INVISIBLE_OR_CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;

/** Single-line text (names, titles, codes): strips junk, collapses whitespace, trims, caps length. */
export function cleanLine(value: unknown, maxLen = 200): string {
  if (typeof value !== 'string') return '';
  return value
    .normalize('NFC')
    .replace(INVISIBLE_OR_CONTROL, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/** Multi-line text (notes, descriptions): strips junk but keeps line breaks. */
export function cleanMultiline(value: unknown, maxLen = 5000): string {
  if (typeof value !== 'string') return '';
  return value
    .normalize('NFC')
    .replace(INVISIBLE_OR_CONTROL, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim()
    .slice(0, maxLen);
}

/**
 * Returns a normalised http(s) URL string, or null if the value is not a safe
 * web link. Rejects javascript:, data:, file:, vbscript: etc.
 */
export function safeHttpUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** Opens a web link in a new tab without giving the opened page access to this one. */
export function openExternalUrl(value: unknown): boolean {
  const url = safeHttpUrl(value);
  if (!url) return false;
  window.open(url, '_blank', 'noopener,noreferrer');
  return true;
}

// ── Password policy (used at sign-up only; sign-in never applies it) ─────────
// The password itself is hashed by Firebase Authentication on Google's servers
// (scrypt) — the app never stores or logs it. This only rejects obviously weak
// choices before an account is created.
const COMMON_PASSWORDS = new Set([
  'password', 'password1', 'password123', '12345678', '123456789', '1234567890',
  'qwertyuiop', 'qwerty123', 'iloveyou', 'admin123', 'welcome1', 'welcome123',
  'abc12345', 'abcd1234', '11111111', '00000000', 'passw0rd', 'letmein123',
  'studibyte', 'studibyte1', 'studibyte123', 'polyibadan', 'polyibadan1',
]);

/** Returns an error message, or null if the password is acceptable. */
export function passwordProblem(password: string, email = ''): string | null {
  if (password.length < 8) return 'Password must be at least 8 characters.';
  if (password.length > 128) return 'Password is too long.';
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return 'Use at least one letter and one number.';
  }
  if (COMMON_PASSWORDS.has(password.toLowerCase())) return 'That password is too common. Please choose another.';
  if (/^(.)\1+$/.test(password)) return 'That password is too simple. Please choose another.';
  const local = email.split('@')[0]?.toLowerCase();
  if (local && local.length >= 4 && password.toLowerCase().includes(local)) {
    return 'Your password should not contain your email name.';
  }
  return null;
}
