// src/pages/admin/AdminDashboard.tsx
//
// Admin dashboard: billing switches, sales revenue, student manager, expiring
// premium list and an audit log. Route-guarded by RequireAdmin (UI only).
// The real security boundary is server-side: every action below calls a Cloud
// Function (firebase-functions/src/adminTools.ts) that re-checks admins/{uid}.

import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore';
import {
  BarChart3, Bell, Crown, LogOut, MailCheck, RefreshCw, Search, ShieldCheck, UserCheck, UserX, Users, Wallet,
} from 'lucide-react';
import { db } from '../../services/firebase';
import { useAdminAuth } from '../../hooks/useAdminAuth';
import { ROUTES } from '../../routes';
import QrRepsPanel from './QrRepsPanel';
import {
  AdminOverview, AdminUser, BillingConfig,
  describeAdminError, findUser, getOverview, grantPremium, revokePremium,
  setBilling, setUserDisabled, verifyUserEmail,
} from '../../services/adminTools';

interface AuditRow { id: string; action: string; targetUid: string | null; at: number | null }

const naira = (n: number) => `₦${Math.round(n).toLocaleString('en-NG')}`;
const shortId = (id: string) => (id.length > 12 ? `${id.slice(0, 6)}…${id.slice(-4)}` : id);
const fmtDateTime = (ms: number) =>
  new Date(ms).toLocaleString('en-NG', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const fmtDate = (ms: number) =>
  new Date(ms).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' });

const ACTION_LABELS: Record<string, string> = {
  set_billing: 'Changed billing switch',
  find_user: 'Looked up a student',
  grant_premium: 'Granted premium',
  revoke_premium: 'Revoked premium',
  verify_email: 'Verified an email',
  disable_user: 'Disabled an account',
  enable_user: 'Enabled an account',
  qr_rep_approved: 'Approved a course rep',
  qr_rep_rejected: 'Rejected a course rep request',
  qr_rep_revoked: 'Removed a course rep',
};

const cardClass = 'p-4 rounded-2xl bg-dark-900/40 border border-white/5';
const labelClass = 'text-[10px] font-bold text-dark-500 uppercase tracking-wider';
const inputClass =
  'w-full px-3 py-2.5 rounded-xl bg-dark-900/60 border border-white/10 text-sm text-white placeholder:text-dark-600 focus:outline-none focus:border-green-500/50';
const btnClass =
  'px-3 py-2 rounded-xl text-xs font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed';

function Toggle({
  checked, onChange, disabled, label,
}: { checked: boolean; onChange: (next: boolean) => void; disabled?: boolean; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="relative w-12 h-7 rounded-full flex-shrink-0 transition-colors disabled:opacity-50"
      style={{ background: checked ? '#22c55e' : 'rgba(255,255,255,0.12)' }}
    >
      <span
        className="absolute top-0.5 w-6 h-6 rounded-full bg-white transition-all"
        style={{ left: checked ? 22 : 2 }}
      />
    </button>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className={cardClass}>
      <p className={labelClass}>{label}</p>
      <p className="text-xl font-black text-white mt-1">{value}</p>
      {hint && <p className="text-[11px] text-dark-500 mt-0.5">{hint}</p>}
    </div>
  );
}

export default function AdminDashboard() {
  const { user, logout } = useAdminAuth();
  const navigate = useNavigate();

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loadError, setLoadError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [switching, setSwitching] = useState<keyof BillingConfig | null>(null);
  const [audit, setAudit] = useState<AuditRow[]>([]);

  const [search, setSearch] = useState('');
  const [searching, setSearching] = useState(false);
  const [found, setFound] = useState<AdminUser | null>(null);
  const [searchError, setSearchError] = useState('');
  const [days, setDays] = useState('30');
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const loadAudit = useCallback(async () => {
    try {
      const snap = await getDocs(query(collection(db, 'adminAuditLog'), orderBy('createdAt', 'desc'), limit(20)));
      setAudit(snap.docs.map((d) => ({
        id: d.id,
        action: String(d.get('action') ?? ''),
        targetUid: (d.get('targetUid') as string | null) ?? null,
        at: d.get('createdAt')?.toMillis?.() ?? null,
      })));
    } catch {
      setAudit([]); // rules not deployed yet, or no entries
    }
  }, []);

  const load = useCallback(async () => {
    setRefreshing(true);
    setLoadError('');
    try {
      setOverview(await getOverview());
    } catch (error) {
      setLoadError(describeAdminError(error));
    } finally {
      setRefreshing(false);
    }
    void loadAudit();
  }, [loadAudit]);

  useEffect(() => { void load(); }, [load]);

  const handleLogout = async () => {
    await logout();
    navigate(ROUTES.adminLogin, { replace: true });
  };

  const handleToggle = async (key: keyof BillingConfig, next: boolean) => {
    if (switching) return;
    if (!next) {
      const message = key === 'premiumEnforced'
        ? 'Turn premium OFF for everyone? Every premium feature becomes free for all students until you switch it back on.'
        : 'Turn payments OFF? Students will not be able to start new checkouts. Existing premium keeps working.';
      if (!window.confirm(message)) return;
    }
    setSwitching(key);
    setNotice(null);
    try {
      const billing = await setBilling({ [key]: next });
      setOverview((prev) => (prev ? { ...prev, billing } : prev));
      setNotice({ type: 'success', message: 'Billing switch updated.' });
      void loadAudit();
    } catch (error) {
      setNotice({ type: 'error', message: describeAdminError(error) });
    } finally {
      setSwitching(null);
    }
  };

  const handleSearch = async () => {
    const text = search.trim();
    if (!text || searching) return;
    setSearching(true);
    setSearchError('');
    setNotice(null);
    setFound(null);
    try {
      setFound(await findUser(text));
      void loadAudit();
    } catch (error) {
      setSearchError(describeAdminError(error));
    } finally {
      setSearching(false);
    }
  };

  const runAction = async (name: string, successMessage: string, action: () => Promise<unknown>) => {
    if (!found || busy) return;
    setBusy(name);
    setNotice(null);
    try {
      await action();
      setFound(await findUser(found.uid));
      setNotice({ type: 'success', message: successMessage });
      void load();
    } catch (error) {
      setNotice({ type: 'error', message: describeAdminError(error) });
    } finally {
      setBusy(null);
    }
  };

  const grantDays = Number(days);
  const grantValid = Number.isInteger(grantDays) && grantDays >= 1 && grantDays <= 365;
  const maxDaily = overview ? Math.max(1, ...overview.revenue.daily.map((d) => d.amount)) : 1;

  return (
    <div className="max-w-3xl mx-auto px-5 py-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck size={16} className="text-green-400" />
          <h1 className="text-base font-black text-white">Admin Dashboard</h1>
        </div>
        <div className="flex items-center gap-3">
          {user?.email && <span className="text-[11px] text-dark-500 hidden sm:inline">{user.email}</span>}
          <button
            onClick={() => navigate(ROUTES.notificationsAdmin)}
            className="flex items-center gap-1.5 text-[11px] font-bold text-dark-400 hover:text-white transition-colors"
          >
            <Bell size={12} /> Notifications
          </button>
          <button
            onClick={handleLogout}
            className="flex items-center gap-1.5 text-[11px] font-bold text-dark-400 hover:text-red-400 transition-colors"
          >
            <LogOut size={12} /> Logout
          </button>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="p-3 rounded-xl text-xs font-bold"
          style={{
            background: notice.type === 'success' ? 'rgba(34,197,94,0.12)' : 'rgba(239,68,68,0.12)',
            color: notice.type === 'success' ? '#4ade80' : '#f87171',
          }}
        >
          {notice.message}
        </div>
      )}

      {loadError && (
        <div role="alert" className="p-3 rounded-xl text-xs font-bold bg-red-500/10 text-red-400">
          {loadError}
        </div>
      )}

      {/* Billing switches */}
      <section className={`${cardClass} space-y-4`} aria-labelledby="billing-heading">
        <div className="flex items-center gap-2">
          <Crown size={14} className="text-yellow-400" />
          <h2 id="billing-heading" className="text-sm font-black text-white">Premium and payments</h2>
        </div>
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-white">Payments</p>
            <p className="text-xs text-dark-400 mt-0.5">
              Off hides the Pay button and blocks new checkouts. Students who already have premium keep it.
            </p>
          </div>
          <Toggle
            label="Payments enabled"
            checked={overview?.billing.paymentsEnabled ?? true}
            disabled={!overview || switching !== null}
            onChange={(next) => handleToggle('paymentsEnabled', next)}
          />
        </div>
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-white">Premium enforced</p>
            <p className="text-xs text-dark-400 mt-0.5">
              Off makes every premium feature free for all students (for example a free promo week).
            </p>
          </div>
          <Toggle
            label="Premium enforced"
            checked={overview?.billing.premiumEnforced ?? true}
            disabled={!overview || switching !== null}
            onChange={(next) => handleToggle('premiumEnforced', next)}
          />
        </div>
      </section>

      {/* Stats */}
      <section aria-label="Overview" className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BarChart3 size={14} className="text-green-400" />
            <h2 className="text-sm font-black text-white">Overview</h2>
          </div>
          <button
            onClick={() => void load()}
            disabled={refreshing}
            className="flex items-center gap-1.5 text-[11px] font-bold text-dark-400 hover:text-white transition-colors disabled:opacity-50"
          >
            <RefreshCw size={12} className={refreshing ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>

        {!overview && !loadError && <p className="text-xs text-dark-500">Loading…</p>}

        {overview && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Stat label="Students" value={overview.stats.totalUsers.toLocaleString('en-NG')} />
              <Stat
                label="Active premium"
                value={String(overview.stats.activePremium)}
                hint={`${overview.stats.activeTrials} trial · ${overview.stats.activePaid} paid · ${overview.stats.activeGranted} granted`}
              />
              <Stat label="Paid orders" value={String(overview.stats.paidOrders)} />
              <Stat label="All-time revenue" value={naira(overview.revenue.allTime)} />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <Stat label="Today" value={naira(overview.revenue.today)} />
              <Stat label="Last 7 days" value={naira(overview.revenue.last7)} />
              <Stat label="Last 30 days" value={naira(overview.revenue.last30)} />
            </div>

            {/* 30-day chart */}
            <div className={cardClass}>
              <div className="flex items-center gap-2 mb-3">
                <Wallet size={13} className="text-green-400" />
                <p className={labelClass}>Daily sales, last 30 days</p>
              </div>
              <div className="flex items-end gap-px h-24" role="img" aria-label="Bar chart of daily sales for the last 30 days">
                {overview.revenue.daily.map((d) => (
                  <div
                    key={d.date}
                    title={`${d.date}: ${naira(d.amount)} (${d.count} payment${d.count === 1 ? '' : 's'})`}
                    className="flex-1 rounded-t-sm"
                    style={{
                      height: `${Math.max(d.amount > 0 ? 6 : 2, (d.amount / maxDaily) * 100)}%`,
                      background: d.amount > 0 ? '#22c55e' : 'rgba(255,255,255,0.08)',
                    }}
                  />
                ))}
              </div>
              <div className="flex justify-between mt-1.5 text-[10px] text-dark-600">
                <span>{overview.revenue.daily[0]?.date}</span>
                <span>{overview.revenue.daily[overview.revenue.daily.length - 1]?.date}</span>
              </div>
              <p className="text-[10px] text-dark-600 mt-2">
                Revenue counts each paid order at its checkout price. Compare against the Bachs dashboard for settled amounts.
              </p>
            </div>

            {/* Recent payments */}
            <div className={cardClass}>
              <p className={`${labelClass} mb-2`}>Recent payments</p>
              {overview.revenue.recent.length === 0 ? (
                <p className="text-xs text-dark-500">No payments yet.</p>
              ) : (
                <ul className="divide-y divide-white/5">
                  {overview.revenue.recent.map((p) => (
                    <li key={p.orderId} className="py-2 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-white">{naira(p.amount)}</p>
                        <p className="text-[11px] text-dark-500 truncate">
                          Student {shortId(p.uid)} · {fmtDateTime(p.paidAt)}
                        </p>
                      </div>
                      <button
                        onClick={() => { setSearch(p.uid); }}
                        className="text-[11px] font-bold text-green-400 hover:text-green-300 flex-shrink-0"
                      >
                        Use id
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </section>

      {/* Student manager */}
      <section className={`${cardClass} space-y-3`} aria-labelledby="students-heading">
        <div className="flex items-center gap-2">
          <Users size={14} className="text-green-400" />
          <h2 id="students-heading" className="text-sm font-black text-white">Student manager</h2>
        </div>
        <div className="flex gap-2">
          <input
            className={inputClass}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') void handleSearch(); }}
            placeholder="Email, username or user id"
            aria-label="Search for a student"
            autoCapitalize="none"
            autoCorrect="off"
          />
          <button
            onClick={() => void handleSearch()}
            disabled={searching || !search.trim()}
            className={`${btnClass} bg-green-500 text-dark-950 flex items-center gap-1.5`}
          >
            <Search size={13} /> {searching ? 'Searching…' : 'Find'}
          </button>
        </div>
        {searchError && <p role="alert" className="text-xs font-bold text-red-400">{searchError}</p>}

        {found && (
          <div className="p-4 rounded-xl bg-dark-900/60 border border-white/5 space-y-3">
            <div>
              <p className="text-sm font-bold text-white break-all">{found.email ?? 'No email'}</p>
              <p className="text-[11px] text-dark-500 break-all">
                {found.username ? `@${found.username} · ` : ''}{found.uid}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <p className="text-dark-400">
                Email:{' '}
                <span className={found.emailVerified ? 'text-green-400 font-bold' : 'text-yellow-400 font-bold'}>
                  {found.emailVerified ? 'Verified' : 'Not verified'}
                </span>
              </p>
              <p className="text-dark-400">
                Account:{' '}
                <span className={found.disabled ? 'text-red-400 font-bold' : 'text-white font-bold'}>
                  {found.disabled ? 'Disabled' : 'Active'}
                </span>
              </p>
              <p className="text-dark-400">
                Premium:{' '}
                <span className={found.entitlement.active ? 'text-green-400 font-bold' : 'text-white font-bold'}>
                  {found.entitlement.active && found.entitlement.premiumUntil
                    ? `Until ${fmtDate(found.entitlement.premiumUntil)}`
                    : 'None'}
                </span>
              </p>
              <p className="text-dark-400">
                Trial used: <span className="text-white font-bold">{found.entitlement.trialUsed ? 'Yes' : 'No'}</span>
              </p>
              {found.entitlement.source && (
                <p className="text-dark-400">Source: <span className="text-white font-bold">{found.entitlement.source}</span></p>
              )}
              {found.lastSignInAt && (
                <p className="text-dark-400 col-span-2">Last sign-in: <span className="text-white">{found.lastSignInAt}</span></p>
              )}
            </div>

            {/* Actions */}
            <div className="flex flex-wrap gap-2 pt-1">
              {!found.emailVerified && (
                <button
                  disabled={busy !== null}
                  onClick={() => void runAction('verify', 'Email marked as verified. The student must sign out and back in.', () => verifyUserEmail(found.uid))}
                  className={`${btnClass} bg-blue-500/15 text-blue-300 flex items-center gap-1.5`}
                >
                  <MailCheck size={13} /> {busy === 'verify' ? 'Verifying…' : 'Verify email'}
                </button>
              )}
              <button
                disabled={busy !== null}
                onClick={() => {
                  if (!window.confirm(found.disabled ? 'Enable this account?' : 'Disable this account? The student will be signed out.')) return;
                  void runAction('disable', found.disabled ? 'Account enabled.' : 'Account disabled.', () => setUserDisabled(found.uid, !found.disabled));
                }}
                className={`${btnClass} ${found.disabled ? 'bg-green-500/15 text-green-300' : 'bg-red-500/10 text-red-300'} flex items-center gap-1.5`}
              >
                {found.disabled ? <UserCheck size={13} /> : <UserX size={13} />}
                {found.disabled ? 'Enable account' : 'Disable account'}
              </button>
              {found.entitlement.active && (
                <button
                  disabled={busy !== null}
                  onClick={() => {
                    if (!window.confirm('Remove this student’s premium access now?')) return;
                    void runAction('revoke', 'Premium revoked.', () => revokePremium(found.uid));
                  }}
                  className={`${btnClass} bg-red-500/10 text-red-300`}
                >
                  {busy === 'revoke' ? 'Revoking…' : 'Revoke premium'}
                </button>
              )}
            </div>

            <div className="flex items-end gap-2 pt-1">
              <div className="flex-1">
                <label htmlFor="grant-days" className={`${labelClass} block mb-1.5`}>Give premium for (days)</label>
                <input
                  id="grant-days"
                  className={inputClass}
                  inputMode="numeric"
                  value={days}
                  onChange={(e) => setDays(e.target.value.replace(/\D/g, '').slice(0, 3))}
                />
              </div>
              <button
                disabled={busy !== null || !grantValid}
                onClick={() => void runAction('grant', `Premium added for ${grantDays} day${grantDays === 1 ? '' : 's'}.`, () => grantPremium(found.uid, grantDays))}
                className={`${btnClass} bg-green-500 text-dark-950`}
              >
                {busy === 'grant' ? 'Granting…' : 'Give premium'}
              </button>
            </div>
            <p className="text-[10px] text-dark-600">
              Granted access is added on top of any time the student already has, and is not counted as revenue.
            </p>
          </div>
        )}
      </section>

      {/* Expiring soon */}
      {overview && overview.expiringSoon.length > 0 && (
        <section className={cardClass} aria-labelledby="expiring-heading">
          <h2 id="expiring-heading" className={`${labelClass} mb-2`}>Premium ending within 3 days</h2>
          <ul className="divide-y divide-white/5">
            {overview.expiringSoon.map((e) => (
              <li key={e.uid} className="py-2 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-white">Student {shortId(e.uid)}</p>
                  <p className="text-[11px] text-dark-500">{e.source} · ends {fmtDateTime(e.premiumUntil)}</p>
                </div>
                <button onClick={() => setSearch(e.uid)} className="text-[11px] font-bold text-green-400 hover:text-green-300 flex-shrink-0">
                  Use id
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Course reps (QR attendance) */}
      <QrRepsPanel />

      {/* Audit log */}
      <section className={cardClass} aria-labelledby="audit-heading">
        <h2 id="audit-heading" className={`${labelClass} mb-2`}>Recent admin activity</h2>
        {audit.length === 0 ? (
          <p className="text-xs text-dark-500">Nothing yet.</p>
        ) : (
          <ul className="divide-y divide-white/5">
            {audit.map((row) => (
              <li key={row.id} className="py-2 flex items-center justify-between gap-3">
                <p className="text-xs text-white">
                  {ACTION_LABELS[row.action] ?? row.action}
                  {row.targetUid ? <span className="text-dark-500"> · {shortId(row.targetUid)}</span> : null}
                </p>
                {row.at && <span className="text-[11px] text-dark-500 flex-shrink-0">{fmtDateTime(row.at)}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
