import { motion, useReducedMotion } from 'framer-motion';
import { LayoutDashboard, CalendarDays, CheckSquare, Grid2X2, Settings } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ROUTES } from '../../routes';
import { useMessagesUnread } from '../../hooks/useMessagesUnread';
import './bottom-nav.css';

const tabs = [
  { to: ROUTES.app.root,       icon: LayoutDashboard, label: 'Home' },
  { to: ROUTES.app.timetable,  icon: CalendarDays,    label: 'Schedule' },
  { to: ROUTES.app.attendance, icon: CheckSquare,     label: 'Attend' },
  { to: ROUTES.app.more,       icon: Grid2X2,         label: 'More' },
  { to: ROUTES.app.settings,   icon: Settings,        label: 'Profile' },
] as const;

export default function BottomNav() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const reduceMotion = useReducedMotion();
  const { hasUnread } = useMessagesUnread();

  return (
    <nav className="bn" aria-label="Main navigation">
      <div className="bn-glass" aria-hidden="true" />
      <div className="bn-inner">
        {tabs.map(tab => {
          const Icon = tab.icon;
          const isActive = pathname === tab.to
            || (tab.to === ROUTES.app.more && pathname === ROUTES.app.messages);
          const showUnreadDot = tab.to === ROUTES.app.more && hasUnread;

          return (
            <motion.button
              key={tab.to}
              type="button"
              className="bn-tab"
              data-active={isActive}
              aria-current={isActive ? 'page' : undefined}
              aria-label={showUnreadDot ? `${tab.label}, new messages` : undefined}
              onClick={() => navigate(tab.to)}
              whileTap={reduceMotion ? undefined : { scale: 0.9 }}
              transition={{ type: 'spring', stiffness: 500, damping: 25 }}
            >
              {isActive && (
                <motion.span
                  layoutId="nav-pill"
                  className="bn-pill"
                  aria-hidden="true"
                  transition={reduceMotion ? { duration: 0 } : { type: 'spring', bounce: 0.25, duration: 0.45 }}
                />
              )}

              <span className="bn-icon">
                <Icon
                  size={21}
                  strokeWidth={isActive ? 2.1 : 1.7}
                  fill={isActive ? 'currentColor' : 'none'}
                  fillOpacity={isActive ? 0.16 : 0}
                />
                {showUnreadDot && (
                  <span className="absolute -top-1 -right-1.5 flex w-3 h-3" aria-hidden="true">
                    <span className="absolute inline-flex w-full h-full rounded-full bg-green-400 opacity-75 animate-ping motion-reduce:animate-none" />
                    <span className="relative inline-flex w-3 h-3 rounded-full bg-green-400 border-2" style={{ borderColor: 'var(--bg-base)' }} />
                  </span>
                )}
                {isActive && !showUnreadDot && <span className="bn-dot" aria-hidden="true" />}
              </span>

              <span className="bn-label">{tab.label}</span>
            </motion.button>
          );
        })}
      </div>
    </nav>
  );
}
