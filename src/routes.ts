export const ROUTES = {
  home: '/',
  about: '/about',
  features: '/features',
  faq: '/faq',
  contact: '/contact',
  privacy: '/privacy',
  terms: '/terms',
  cookies: '/cookies',
  support: '/support',
  guides: '/guides',
  guideDetail: '/guides/:slug',
  auth: '/auth',
  welcome: '/welcome',
  onboarding: '/onboarding',
  adminLogin: '/admin-login',
  notificationsAdmin: '/notificationsAdmin',
  adminDashboard: '/admin',
  app: {
    root: '/app',
    timetable: '/app/timetable',
    attendance: '/app/attendance',
    more: '/app/more',
    settings: '/app/settings',
    gpa: '/app/gpa',
    timer: '/app/timer',
    assignments: '/app/assignments',
    materials: '/app/materials',
    import: '/app/import',
    ai: '/app/ai',
    examPrep: '/app/exam-prep',
    squads: '/app/squads',
    budget: '/app/budget',
    flashcards: '/app/flashcards',
    news: '/app/news',
    premium: '/app/premium',
    messages: '/app/messages',
    qrScan: '/app/qr-attendance',
    qrRep: '/app/qr-attendance/rep',
  },
} as const;

export const PUBLIC_PATHS: string[] = [
  ROUTES.home, ROUTES.about, ROUTES.features, ROUTES.faq,
  ROUTES.contact, ROUTES.privacy, ROUTES.terms, ROUTES.cookies, ROUTES.support,
  ROUTES.guides,
];

export const INNER_APP_PATHS: string[] = [
  ROUTES.app.gpa, ROUTES.app.timer, ROUTES.app.assignments,
  ROUTES.app.materials, ROUTES.app.ai, ROUTES.app.import,
  ROUTES.app.examPrep, ROUTES.app.squads, ROUTES.app.budget,
  ROUTES.app.flashcards, ROUTES.app.premium,
];

// Prefix patterns for dynamic inner-app routes that aren't in the static
// exact-match list above (e.g. /app/squads/join/:squadId). Checked with
// startsWith, so keep entries as full path prefixes.
const INNER_APP_PATH_PREFIXES: string[] = [
  `${ROUTES.app.squads}/join`,
  ROUTES.app.qrScan, // QR attendance: scan page, rep console, print sheet
];

/**
 * True if `pathname` should hide the bottom nav — either an exact static
 * inner-app path, or one matching a dynamic inner-app prefix.
 */
export function isInnerAppPath(pathname: string): boolean {
  return INNER_APP_PATHS.includes(pathname)
    || INNER_APP_PATH_PREFIXES.some(prefix => pathname.startsWith(prefix));
}

// Routes handled entirely outside the student auth/onboarding gates in
// App.tsx — signing in here does not require or trigger student onboarding.
export const ADMIN_PATHS: string[] = [ROUTES.adminLogin, ROUTES.notificationsAdmin, ROUTES.adminDashboard];