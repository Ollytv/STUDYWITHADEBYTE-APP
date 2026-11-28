// src/pages/qr/useDailyCode.ts — loads today's code for a course and re-fetches when the day rolls over.
import { useCallback, useEffect, useState } from 'react';
import { DailyCode, QrSessionInfo, describeQrError, getDailyCode } from '../../services/qrAttendance';

export function useDailyCode(courseId: string | undefined) {
  const [code, setCode] = useState<DailyCode | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!courseId) return;
    try {
      setCode(await getDailyCode(courseId));
      setError('');
    } catch (e) {
      setError(describeQrError(e));
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  useEffect(() => { setLoading(true); void load(); }, [load]);

  // The code is only valid for one Lagos day. When the current one expires
  // (or the tab wakes up later), fetch the new day's code.
  useEffect(() => {
    if (!code) return;
    const check = () => { if (Date.now() >= code.expiresAt) void load(); };
    const id = window.setInterval(check, 30_000);
    document.addEventListener('visibilitychange', check);
    return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', check); };
  }, [code, load]);

  return { code, setCode, error, loading, reload: load };
}

export type SessionState = 'open' | 'closed' | 'not_yet' | 'ended';

export function sessionState(s: QrSessionInfo, now: number): SessionState {
  if (s.closed) return 'closed';
  if (now < s.opensAt) return 'not_yet';
  if (now > s.closesAt) return 'ended';
  return 'open';
}

export const STATE_LABEL: Record<SessionState, { text: string; color: string; bg: string }> = {
  open:    { text: 'Check-in open',        color: '#4ade80', bg: 'rgba(34,197,94,0.12)' },
  closed:  { text: 'Closed by you',        color: '#f87171', bg: 'rgba(248,113,113,0.12)' },
  not_yet: { text: 'Opens soon',           color: '#fbbf24', bg: 'rgba(251,191,36,0.12)' },
  ended:   { text: 'Check-in window ended', color: '#9ca3af', bg: 'rgba(156,163,175,0.12)' },
};
