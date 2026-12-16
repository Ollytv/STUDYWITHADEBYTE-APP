import { lazy, Suspense, useEffect, useState } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useStore } from './hooks/useStore';
import { useNotifications } from './hooks/useNotifications';
import { ROUTES, PUBLIC_PATHS, ADMIN_PATHS, isInnerAppPath } from './routes';
import { RequireAdmin } from './components/admin/RequireAdmin';
import { useAdSense, isAdEligiblePath } from './hooks/useAdSense';
import { connectUserPresence } from './services/presence';
import { MessagesUnreadProvider } from './hooks/useMessagesUnread';
import BottomNav from './components/layout/BottomNav';
import { NotificationAlert } from './components/ui/NotificationAlert';
import InstallPrompt from './components/ui/InstallPrompt';
import UpdateToast from './components/ui/UpdateToast';
import SplashScreen from './pages/SplashScreen';
import Landing from './pages/Landing';
import WelcomeIntro from './pages/WelcomeIntro';
import AuthScreen from './pages/AuthScreen';
import Onboarding from './pages/Onboarding';

// ── Lazy-loaded routes ────────────────────────────────────────────────────
const Dashboard   = lazy(() => import('./pages/Dashboard'));
const Timetable   = lazy(() => import('./pages/Timetable'));
const Attendance  = lazy(() => import('./pages/Attendance'));
const Settings    = lazy(() => import('./pages/Settings'));
const More        = lazy(() => import('./pages/More'));
const ImportPage  = lazy(() => import('./pages/Import'));
const GPA         = lazy(() => import('./pages/GPA'));
const Timer       = lazy(() => import('./pages/Timer'));
const Assignments = lazy(() => import('./pages/Assignments'));
const Materials   = lazy(() => import('./pages/Materials'));
const AIAssistant = lazy(() => import('./pages/AIAssistant'));
const ExamPrep    = lazy(() => import('./pages/ExamPrep'));
const Squads      = lazy(() => import('./pages/Squads'));
const Budget      = lazy(() => import('./pages/Budget'));
const Flashcards  = lazy(() => import('./pages/Flashcards'));
const SquadJoinPage = lazy(() => import('./pages/SquadJoinPage'));
const News        = lazy(() => import('./pages/News'));
const Premium     = lazy(() => import('./pages/Premium'));
const Messages    = lazy(() => import('./pages/Messages'));
// QR class attendance — separate from the manual Attendance page above.
const QrScan      = lazy(() => import('./pages/qr/QrScan'));
const QrRepHome   = lazy(() => import('./pages/qr/RepHome'));
const QrRepCourse = lazy(() => import('./pages/qr/RepCourse'));
const QrRepPrint  = lazy(() => import('./pages/qr/RepPrint'));

const About    = lazy(() => import('./pages/public/About'));
const Features = lazy(() => import('./pages/public/Features'));
const FAQ      = lazy(() => import('./pages/public/FAQ'));
const Contact  = lazy(() => import('./pages/public/PublicPages').then(m => ({ default: m.Contact })));
const Privacy  = lazy(() => import('./pages/public/PublicPages').then(m => ({ default: m.Privacy })));
const Terms    = lazy(() => import('./pages/public/PublicPages').then(m => ({ default: m.Terms })));
const Cookies  = lazy(() => import('./pages/public/PublicPages').then(m => ({ default: m.Cookies })));
const Support  = lazy(() => import('./pages/public/PublicPages').then(m => ({ default: m.Support })));
const Guides       = lazy(() => import('./pages/public/Guides'));
const GuideDetail  = lazy(() => import('./pages/public/GuideDetail'));

// Admin — separate from the student auth/onboarding flow entirely.
const AdminLogin        = lazy(() => import('./pages/admin/AdminLogin'));
const NotificationsAdmin = lazy(() => import('./pages/admin/NotificationsAdmin'));
const AdminDashboard     = lazy(() => import('./pages/admin/AdminDashboard'));

export default function App() {
  const { authLoading, currentUser, hasProfile, initAuth, settings } = useStore();
  const [splashDone, setSplashDone] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const unsubscribe = initAuth();
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    return connectUserPresence();
  }, [currentUser?.uid]);

  useEffect(() => {
    const t = setTimeout(() => setSplashDone(true), 1500);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings?.theme === 'dark');
  }, [settings?.theme]);

  // Ads: signed-out visitors on public content pages only, never inside the app.
  // Also wait for the splash/auth-loading screen to finish so ads can never load over it.
  useAdSense(splashDone && !authLoading && !currentUser && isAdEligiblePath(location.pathname));

  // ── Gate 1: Splash ────────────────────────────────────────────────────
  if (!splashDone || authLoading) {
    return <SplashScreen />;
  }

  // ── Gate 1.5: Admin routes — entirely independent of student auth state ──
  if (ADMIN_PATHS.includes(location.pathname)) {
    return (
      <div className="app-shell bg-surface-base">
        <div className="app-scroll">
          <Suspense fallback={<SplashScreen />}>
            <Routes>
              <Route path={ROUTES.adminLogin} element={<AdminLogin />} />
              <Route
                path={ROUTES.adminDashboard}
                element={
                  <RequireAdmin>
                    <AdminDashboard />
                  </RequireAdmin>
                }
              />
              <Route
                path={ROUTES.notificationsAdmin}
                element={
                  <RequireAdmin>
                    <NotificationsAdmin />
                  </RequireAdmin>
                }
              />
            </Routes>
          </Suspense>
        </div>
      </div>
    );
  }

  // ── Gate 2: Logged out — public marketing site + auth ──────────────────
  if (!currentUser) {
    return (
      <div className="app-shell bg-surface-base">
        <div className="app-scroll">
          <Suspense fallback={<SplashScreen />}>
            <Routes>
              <Route path={ROUTES.home}     element={<Landing onGetStarted={() => navigate(ROUTES.welcome)} />} />
              <Route path={ROUTES.welcome}  element={<WelcomeIntro />} />
              <Route path={ROUTES.about}    element={<About />} />
              <Route path={ROUTES.features} element={<Features />} />
              <Route path={ROUTES.faq}      element={<FAQ />} />
              <Route path={ROUTES.contact}  element={<Contact />} />
              <Route path={ROUTES.privacy}  element={<Privacy />} />
              <Route path={ROUTES.terms}    element={<Terms />} />
              <Route path={ROUTES.cookies}  element={<Cookies />} />
              <Route path={ROUTES.support}  element={<Support />} />
              <Route path={ROUTES.guides}      element={<Guides />} />
              <Route path={ROUTES.guideDetail} element={<GuideDetail />} />
              <Route path={ROUTES.auth}     element={<AuthScreen />} />
              <Route path="*" element={<Navigate to={ROUTES.home} replace />} />
            </Routes>
          </Suspense>
        </div>
        <UpdateToast />
      </div>
    );
  }

  // ── Gate 3: Logged in, no profile yet → Onboarding ─────────────────────
  if (!hasProfile) {
    return (
      <div className="app-shell bg-surface-base">
        <div className="app-scroll">
          <Suspense fallback={<SplashScreen />}>
            <Routes>
              <Route path={ROUTES.onboarding} element={<Onboarding />} />
              <Route path={ROUTES.privacy}    element={<Privacy />} />
              <Route path={ROUTES.terms}      element={<Terms />} />
              <Route path={ROUTES.cookies}    element={<Cookies />} />
              <Route path="*" element={<Navigate to={ROUTES.onboarding} replace />} />
            </Routes>
          </Suspense>
        </div>
        <InstallPrompt />
        <UpdateToast />
      </div>
    );
  }

  // ── Gate 4: Fully authenticated → App shell ────────────────────────────
  return (
    <Routes>
      <Route path={`${ROUTES.app.root}/*`} element={<MainApp />} />
      {/* Legal pages stay reachable while signed in (cookie banner and consent links point here). */}
      <Route path={ROUTES.privacy} element={<Suspense fallback={<SplashScreen />}><Privacy /></Suspense>} />
      <Route path={ROUTES.terms}   element={<Suspense fallback={<SplashScreen />}><Terms /></Suspense>} />
      <Route path={ROUTES.cookies} element={<Suspense fallback={<SplashScreen />}><Cookies /></Suspense>} />
      <Route path="*" element={<Navigate to={ROUTES.app.root} replace />} />
    </Routes>
  );
}

function MainApp() {
  const { alert, dismissAlert } = useNotifications();
  const location = useLocation();

  const showBottomNav = !isInnerAppPath(location.pathname);

  return (
    <MessagesUnreadProvider>
    <div className="app-shell bg-surface-base">
      <NotificationAlert visible={alert.visible} payload={alert.payload} onDismiss={dismissAlert} />
      <InstallPrompt />
      <UpdateToast />

      <div className={`app-scroll${showBottomNav ? ' has-bottom-nav' : ''}`}>
        <Suspense fallback={<SplashScreen />}>
          <Routes>
            <Route index              element={<Dashboard />} />
            <Route path="timetable"   element={<Timetable />} />
            <Route path="attendance"  element={<Attendance />} />
            <Route path="settings"    element={<Settings />} />
            <Route path="more"        element={<More />} />
            <Route path="import"      element={<ImportPage />} />
            <Route path="gpa"         element={<GPA />} />
            <Route path="timer"       element={<Timer />} />
            <Route path="assignments" element={<Assignments />} />
            <Route path="materials"   element={<Materials />} />
            <Route path="ai"          element={<AIAssistant />} />
            <Route path="exam-prep"   element={<ExamPrep />} />
            <Route path="squads"      element={<Squads />} />
            <Route path="squads/join/:squadId" element={<SquadJoinPage />} />
            <Route path="budget"      element={<Budget />} />
            <Route path="flashcards"  element={<Flashcards />} />
            <Route path="news"        element={<News />} />
            <Route path="messages"    element={<Messages />} />
            <Route path="premium"     element={<Premium />} />
            <Route path="qr-attendance"                       element={<QrScan />} />
            <Route path="qr-attendance/rep"                   element={<QrRepHome />} />
            <Route path="qr-attendance/rep/:courseId"         element={<QrRepCourse />} />
            <Route path="qr-attendance/rep/:courseId/print"   element={<QrRepPrint />} />
            <Route path="*" element={<Navigate to={ROUTES.app.root} replace />} />
          </Routes>
        </Suspense>
      </div>

      {showBottomNav && <BottomNav />}
    </div>
    </MessagesUnreadProvider>
  );
}