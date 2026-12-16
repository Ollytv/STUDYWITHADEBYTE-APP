import { create } from 'zustand';
import { persist } from 'zustand/middleware';
// import line — remove TabRoute
import {
  CourseClass, AttendanceRecord, StudentProfile, AppSettings,
  GPACourse, Assignment, StudySession, CourseMaterial, Semester,
  DEFAULT_PROGRAM_LEVEL, DEFAULT_CGPA_SCALE,
} from '../types';
import * as db from '../services/db';
import { signUp as fbSignUp, signIn as fbSignIn, signOut as fbSignOut, resetPassword as fbResetPassword, signInWithGoogle as fbSignInWithGoogle, onAuthChange, completeGoogleRedirect, AuthUser, type SignUpConsent } from '../services/auth';
import { generateId } from '../utils/id';

type AppSettingsExtended = AppSettings & { pin?: string };

const DEFAULT_SETTINGS: AppSettingsExtended = {
  theme: 'dark',
  notifications: { enabled: false, tenMinsBefore: true, thirtyMinsBefore: true, oneHourBefore: false, sound: true },
  firstLaunch: true,
  onboardingComplete: false,
  dataVersion: 3,
  pin: '',
};

const PERSIST_KEY = 'studywithadebyte-v3';

/**
 * Coerce any fields that must be numeric but may have been stored as strings
 * due to the Select → onChange → string pipeline.
 * Specifically: cgpaScale comes back as "3", "4", or "5" from the DOM and
 * may have been written to Firestore as a string before this fix was applied.
 * Calling Number() here heals both old and new documents transparently.
 */
function normaliseProfile(p: StudentProfile | undefined): StudentProfile | undefined {
  if (!p) return p;
  return {
    ...p,
    cgpaScale: p.cgpaScale !== undefined
      ? (Number(p.cgpaScale) as StudentProfile['cgpaScale'])
      : DEFAULT_CGPA_SCALE,
  };
}

// Only used to persist theme preference across sessions — nothing routing-critical
function patchPersistedSettings(patch: Partial<AppSettingsExtended>) {
  try {
    const raw = localStorage.getItem(PERSIST_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    parsed.state = parsed.state || {};
    parsed.state.settings = { ...(parsed.state.settings || {}), ...patch };
    localStorage.setItem(PERSIST_KEY, JSON.stringify(parsed));
  } catch (e) { console.error('patchPersistedSettings:', e); }
}

interface AppState {
  // ── Auth ───────────────────────────────────────────────────────────────────
  currentUser: AuthUser | null;
  authLoading: boolean;   // true until Firebase resolves auth state on boot
  authError: string;
  hasProfile: boolean;    // true if Firestore profile doc exists for this user

  // ── Data ───────────────────────────────────────────────────────────────────
  classes: CourseClass[];
  attendance: AttendanceRecord[];
  gpaCourses: GPACourse[];
  assignments: Assignment[];
  studySessions: StudySession[];
  materials: CourseMaterial[];
  profile: StudentProfile | null;
  settings: AppSettingsExtended;
  isLoading: boolean;
  showAddClass: boolean;
  editingClass: CourseClass | null;
  activeSemester: Semester;
  activeAcademicYear: string;

  // ── Auth actions ───────────────────────────────────────────────────────────
  initAuth: () => () => void;
  signUp: (email: string, password: string, fullName: string, consent?: SignUpConsent) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  clearAuthError: () => void;

  // ── Data actions ───────────────────────────────────────────────────────────
  loadData: () => Promise<void>;
  setShowAddClass: (v: boolean) => void;
  setEditingClass: (c: CourseClass | null) => void;
  setActiveSemester: (s: Semester) => void;
  setActiveAcademicYear: (y: string) => void;
  addClass: (c: Omit<CourseClass, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  updateClass: (id: string, u: Partial<CourseClass>) => Promise<void>;
  deleteClass: (id: string) => Promise<void>;
  importClasses: (classes: Partial<CourseClass>[]) => Promise<void>;
  markAttendance: (classId: string, attended: boolean, note?: string) => Promise<void>;
  updateClassAttendanceStats: (classId: string) => Promise<void>;
  /** Re-read classes + attendance from Firestore (used after a QR check-in updates the tracker server-side). */
  reloadAttendanceData: () => Promise<void>;
  addGPACourse: (c: Omit<GPACourse, 'id'>) => Promise<void>;
  updateGPACourse: (id: string, u: Partial<GPACourse>) => Promise<void>;
  deleteGPACourse: (id: string) => Promise<void>;
  addAssignment: (a: Omit<Assignment, 'id' | 'createdAt'>) => Promise<void>;
  updateAssignment: (id: string, u: Partial<Assignment>) => Promise<void>;
  deleteAssignment: (id: string) => Promise<void>;
  toggleAssignment: (id: string) => Promise<void>;
  addStudySession: (s: Omit<StudySession, 'id'>) => Promise<void>;
  addMaterial: (m: CourseMaterial) => Promise<void>;
  deleteMaterial: (id: string) => Promise<void>;
  saveProfile: (p: StudentProfile) => Promise<void>;
  updateSettings: (u: Partial<AppSettingsExtended>) => Promise<void>;
}

export const useStore = create<AppState>()(
  persist(
    (set, get) => ({
      // ── Initial state ────────────────────────────────────────────────────
      currentUser: null,
      authLoading: true,
      authError: '',
      hasProfile: false,

      classes: [], attendance: [], gpaCourses: [], assignments: [],
      studySessions: [], materials: [], profile: null,
      settings: DEFAULT_SETTINGS,
     isLoading: false,
      showAddClass: false, editingClass: null,
      activeSemester: 'First',
      activeAcademicYear: `${new Date().getFullYear()}/${new Date().getFullYear() + 1}`,

      // ── initAuth ─────────────────────────────────────────────────────────
      // The ONLY place routing state is decided.
      // currentUser + hasProfile are the two flags App.tsx uses.
      // onboardingComplete in settings is NOT used for routing anymore.
      initAuth: () => {
        let profileUnsub: (() => void) | null = null;
        let materialsUnsub: (() => void) | null = null;

        // Finish a Google sign-in that started with a full-page redirect (iPhone
        // home-screen app, or a browser that blocked the popup). On a normal page
        // load this resolves with null. A failure is shown on the login screen.
        void completeGoogleRedirect().catch((e) => {
          set({ authError: friendlyAuthError(e, 'googleRedirect') });
        });

        const authUnsub = onAuthChange(async (user) => {
          // Tear down previous listeners on every auth transition — avoids
          // leaking a listener bound to the previous user's data.
          profileUnsub?.();   profileUnsub = null;
          materialsUnsub?.(); materialsUnsub = null;

          if (!user) {
            // ── LOGGED OUT ──────────────────────────────────────────────────
            // Clear everything. currentUser = null is the ONLY signal
            // App.tsx needs to show the login screen.
            set({
              currentUser: null,
              authLoading: false,
              hasProfile: false,
              classes: [], attendance: [], gpaCourses: [], assignments: [],
              studySessions: [], materials: [], profile: null,
              settings: {
                ...DEFAULT_SETTINGS,
                theme: get().settings.theme, // keep theme preference
              },
            });
            return;
          }

          // ── LOGGED IN ────────────────────────────────────────────────────
          // Step 1: Mark auth as resolved, start profile check
          set({ currentUser: user, authLoading: true });

          try {
            // Step 2: Check Firestore for existing profile
            const existingProfile = await db.getProfile();
            const existingSettings = await db.getSettings();

            if (existingProfile) {
              // Returning user — load all data, go to dashboard
              await get().loadData();
              set({
                authLoading: false,
                hasProfile: true,
                settings: {
                  ...DEFAULT_SETTINGS,
                  ...(existingSettings || {}),
                  theme: get().settings.theme,
                  onboardingComplete: true,
                  firstLaunch: false,
                },
              });

              // ── Real-time cross-device sync ──────────────────────────────
              // Firestore is the source of truth from here on — any change
              // made on another device/tab (avatar upload, new material)
              // pushes straight into local state via these listeners.
              profileUnsub = db.listenToProfile(p => {
                if (p) set({ profile: normaliseProfile(p) || null });
              });
              materialsUnsub = db.listenToMaterials(materials => {
                set({ materials });
              });
            } else {
              // New user — no profile yet, show onboarding
              set({
                authLoading: false,
                hasProfile: false,
                settings: {
                  ...DEFAULT_SETTINGS,
                  theme: get().settings.theme,
                  onboardingComplete: false,
                  firstLaunch: false,
                },
              });
            }
          } catch (e) {
            console.error('initAuth profile check failed:', e);
            set({ authLoading: false, hasProfile: false });
          }
        });

        return () => {
          authUnsub();
          profileUnsub?.();
          materialsUnsub?.();
        };
      },

      // ── signUp ────────────────────────────────────────────────────────────
      signUp: async (email, password, fullName, consent) => {
        set({ authError: '' });
        try {
          await fbSignUp(email.trim(), password, fullName.trim(), consent);
          // onAuthChange fires automatically → sets currentUser, hasProfile=false → Onboarding
        } catch (e) {
          const msg = friendlyAuthError(e, 'signUp');
          set({ authError: msg });
          throw new Error(msg);
        }
      },

      // ── signIn ────────────────────────────────────────────────────────────
      signIn: async (email, password) => {
        set({ authError: '' });
        // Phone keyboards often add a trailing space or capital letter. Trim before
        // calling Firebase, and don't send an empty request at all.
        const cleanEmail = email.trim();
        if (!cleanEmail || !password) {
          const msg = 'Enter your email and password.';
          set({ authError: msg });
          throw new Error(msg);
        }
        try {
          await fbSignIn(cleanEmail, password);
          // onAuthChange fires automatically → sets currentUser, checks profile → Dashboard or Onboarding
        } catch (e) {
          const msg = friendlyAuthError(e, 'signIn');
          set({ authError: msg });
          throw new Error(msg);
        }
      },

      // ── signInWithGoogle ─────────────────────────────────────────────────
      signInWithGoogle: async () => {
        set({ authError: '' });
        try {
          await fbSignInWithGoogle();
          // onAuthChange fires automatically → sets currentUser, checks profile → Dashboard or Onboarding
        } catch (e) {
          // Popup dismissal isn't a real error — don't surface it as one.
          const code = authErrorCode(e);
          if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
            return;
          }
          const msg = friendlyAuthError(e, 'signInWithGoogle');
          set({ authError: msg });
          throw new Error(msg);
        }
      },

      // ── signOut ───────────────────────────────────────────────────────────
      signOut: async () => {
        // Call Firebase signOut — onAuthChange fires → sets currentUser: null → App.tsx shows Login
        await fbSignOut();
        // onAuthChange handles all the state clearing above
      },

      // ── resetPassword ─────────────────────────────────────────────────────
      resetPassword: async (email) => {
        set({ authError: '' });
        const cleanEmail = email.trim();
        if (!cleanEmail) {
          const msg = 'Enter your email address.';
          set({ authError: msg });
          throw new Error(msg);
        }
        try {
          await fbResetPassword(cleanEmail);
          // No currentUser change — this just triggers Firebase to email a reset link.
        } catch (e) {
          const msg = friendlyAuthError(e, 'resetPassword');
          set({ authError: msg });
          throw new Error(msg);
        }
      },

      clearAuthError: () => set({ authError: '' }),

      // ── loadData ──────────────────────────────────────────────────────────
      loadData: async () => {
        set({ isLoading: true });
        try {
          const [classes, profile, dbSettings, gpaCourses, assignments, studySessions, materials] =
            await Promise.all([
              db.getAllClasses(), db.getProfile(), db.getSettings(),
              db.getAllGPACourses(), db.getAllAssignments(),
              db.getAllStudySessions(), db.getAllMaterials(),
            ]);
          const attendanceArrays = await Promise.all(
            classes.map(c => db.getAttendanceByClass(c.id))
          );
          set({
            classes, gpaCourses, assignments, studySessions, materials,
            attendance: attendanceArrays.flat(),
          profile: normaliseProfile(profile || undefined) || null,
            settings: {
              ...DEFAULT_SETTINGS,
              ...(dbSettings || {}),
              theme: get().settings.theme, // never lose theme
            },
            activeSemester: profile?.currentSemester || get().activeSemester,
            activeAcademicYear: profile?.currentAcademicYear || get().activeAcademicYear,
            isLoading: false,
          });
        } catch (e) {
          console.error('loadData error:', e);
          set({ isLoading: false });
        }
      },
      setShowAddClass: v => set({ showAddClass: v }),
      setEditingClass: c => set({ editingClass: c }),
      setActiveSemester: s => set({ activeSemester: s }),
      setActiveAcademicYear: y => set({ activeAcademicYear: y }),

      addClass: async classData => {
        const c: CourseClass = {
          ...classData, id: generateId(),
          createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        };
        await db.saveClass(c);
        set(s => ({ classes: [...s.classes, c] }));
      },

      updateClass: async (id, updates) => {
        const existing = get().classes.find(c => c.id === id);
        if (!existing) return;
        const updated = { ...existing, ...updates, updatedAt: new Date().toISOString() };
        await db.saveClass(updated);
        set(s => ({ classes: s.classes.map(c => c.id === id ? updated : c) }));
      },

      deleteClass: async id => {
        await db.deleteClass(id);
        set(s => ({
          classes: s.classes.filter(c => c.id !== id),
          attendance: s.attendance.filter(a => a.classId !== id),
        }));
      },

      importClasses: async partials => {
        const { activeSemester, activeAcademicYear, profile } = get();
        const newClasses: CourseClass[] = partials.map(cls => ({
          id: cls.id || generateId(),
          courseName: cls.courseName || 'Imported Course',
          courseCode: cls.courseCode || 'N/A',
          lecturer: cls.lecturer || 'TBD',
          day: cls.day || 'Monday',
          startTime: cls.startTime || '08:00',
          endTime: cls.endTime || '09:00',
          venue: cls.venue || 'TBD',
          department: cls.department || profile?.department || '',
          programLevel: cls.programLevel || profile?.programLevel || DEFAULT_PROGRAM_LEVEL,
          colorLabel: cls.colorLabel || 'green',
          totalClassesHeld: 0, totalClassesAttended: 0, attendancePercentage: 0,
          semester: activeSemester, academicYear: activeAcademicYear,
          createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
        }));
        await Promise.all(newClasses.map(c => db.saveClass(c)));
        set(s => ({ classes: [...s.classes, ...newClasses] }));
      },

      markAttendance: async (classId, attended, note) => {
        // Only include `note` in the record if it has an actual value.
        // Firestore rejects documents that contain undefined fields, so we
        // must never spread an undefined optional into the record object.
        const record: AttendanceRecord = {
          id: generateId(), classId,
          date: new Date().toISOString().split('T')[0], attended,
          ...(note !== undefined && note !== '' ? { note } : {}),
        };
        await db.saveAttendance(record);
        // Add record to local state immediately for instant UI feedback
        set(s => ({ attendance: [...s.attendance, record] }));
        // Recalculate stats from Firestore and update classes state
        await get().updateClassAttendanceStats(classId);
      },

      reloadAttendanceData: async () => {
        const classes = await db.getAllClasses();
        const attendanceArrays = await Promise.all(classes.map(c => db.getAttendanceByClass(c.id)));
        set({ classes, attendance: attendanceArrays.flat() });
      },

      updateClassAttendanceStats: async classId => {
        const all = await db.getAttendanceByClass(classId);
        const total    = all.length;
        const attended = all.filter(a => a.attended).length;
        const percentage = total > 0 ? Math.round((attended / total) * 100) : 0;
        // Save updated stats to Firestore
        const existing = get().classes.find(c => c.id === classId);
        if (!existing) return;
        const updated = {
          ...existing,
          totalClassesHeld: total,
          totalClassesAttended: attended,
          attendancePercentage: percentage,
          updatedAt: new Date().toISOString(),
        };
        await db.saveClass(updated);
        // Force update local classes state so Attendance page re-renders
        set(s => ({
          classes: s.classes.map(c => c.id === classId ? updated : c),
        }));
      },

      addGPACourse: async data => {
        const c: GPACourse = { ...data, id: generateId() };
        await db.saveGPACourse(c);
        set(s => ({ gpaCourses: [...s.gpaCourses, c] }));
      },

      updateGPACourse: async (id, updates) => {
        const existing = get().gpaCourses.find(c => c.id === id);
        if (!existing) return;
        const updated = { ...existing, ...updates };
        await db.saveGPACourse(updated);
        set(s => ({ gpaCourses: s.gpaCourses.map(c => c.id === id ? updated : c) }));
      },

      deleteGPACourse: async id => {
        await db.deleteGPACourse(id);
        set(s => ({ gpaCourses: s.gpaCourses.filter(c => c.id !== id) }));
      },

      addAssignment: async data => {
        const a: Assignment = { ...data, id: generateId(), createdAt: new Date().toISOString() };
        await db.saveAssignment(a);
        set(s => ({ assignments: [...s.assignments, a] }));
      },

      updateAssignment: async (id, updates) => {
        const existing = get().assignments.find(a => a.id === id);
        if (!existing) return;
        const updated = { ...existing, ...updates };
        await db.saveAssignment(updated);
        set(s => ({ assignments: s.assignments.map(a => a.id === id ? updated : a) }));
      },

      deleteAssignment: async id => {
        await db.deleteAssignment(id);
        set(s => ({ assignments: s.assignments.filter(a => a.id !== id) }));
      },

      toggleAssignment: async id => {
        const a = get().assignments.find(a => a.id === id);
        if (a) await get().updateAssignment(id, { completed: !a.completed });
      },

      addStudySession: async data => {
        const s: StudySession = { ...data, id: generateId() };
        await db.saveStudySession(s);
        set(st => ({ studySessions: [...st.studySessions, s] }));
      },

      // addMaterial: optimistic local update for instant UI feedback, then
      // persists to Firestore. listenToMaterials() (set up in initAuth)
      // reconciles this with the authoritative copy and is what makes the
      // material appear on other devices/tabs in real time.
      addMaterial: async (material: CourseMaterial) => {
        set(s => ({ materials: [...s.materials.filter(m => m.id !== material.id), material] }));
        await db.saveMaterial(material);
      },

      deleteMaterial: async id => {
        // Optimistic update — remove from UI immediately, then delete from IDB
        set(s => ({ materials: s.materials.filter(m => m.id !== id) }));
        await db.deleteMaterial(id);
      },

      saveProfile: async profile => {
        await db.saveProfile(profile);
        const saved = await db.getProfile();
        const resolved = normaliseProfile(saved || profile);
        set({
          profile: resolved || null,
          hasProfile: true,
          activeSemester: profile.currentSemester,
          activeAcademicYear: profile.currentAcademicYear,
        });
      },

      updateSettings: async updates => {
        const newSettings = { ...get().settings, ...updates };
        // Update Zustand state synchronously first — immediate UI re-render
        set({ settings: newSettings });
        // Persist the FULL settings object (not just theme) so notifications
        // and other preferences survive app reopen
        try {
          const raw = localStorage.getItem(PERSIST_KEY);
          if (raw) {
            const parsed = JSON.parse(raw);
            parsed.state = parsed.state || {};
            // Store full settings so theme AND notifications are persisted
            parsed.state.settings = newSettings;
            localStorage.setItem(PERSIST_KEY, JSON.stringify(parsed));
          }
        } catch (e) { console.error('persist patch error:', e); }
        await db.saveSettings(newSettings).catch(console.error);
      },
    }),
    {
      name: PERSIST_KEY,
      // Persist full settings so theme, notifications, pin all survive reopen
      // Still exclude routing-critical flags like onboardingComplete
      partialize: s => ({
        settings: {
          theme: s.settings.theme,
          notifications: s.settings.notifications,
          pin: (s.settings as any).pin,
        },
        activeSemester: s.activeSemester,
        activeAcademicYear: s.activeAcademicYear,
      }),
    }
  )
);

/** Firebase Auth (and Firestore) error code -> text that is safe and useful to show a student. */
const AUTH_MESSAGES: Record<string, string> = {
  // Credentials and input
  'auth/email-already-in-use': 'An account with this email already exists.',
  'auth/invalid-email': 'Please enter a valid email address.',
  'auth/missing-email': 'Enter your email address.',
  'auth/missing-password': 'Enter your password.',
  'auth/weak-password': 'Password must be at least 6 characters.',
  'auth/user-not-found': 'No account found with this email.',
  'auth/wrong-password': 'Incorrect password. Try again.',
  'auth/invalid-credential': 'Incorrect email or password. If you signed up with Google, use "Sign in with Google".',
  'auth/invalid-login-credentials': 'Incorrect email or password. If you signed up with Google, use "Sign in with Google".',
  'auth/account-exists-with-different-credential':
    'An account already exists with this email using a different sign-in method.',
  'auth/user-disabled': 'This account has been disabled.',
  'auth/user-token-expired': 'Your session expired. Please sign in again.',
  // Limits
  'auth/too-many-requests': 'Too many attempts. Please wait and try again.',
  'auth/quota-exceeded': 'Too many sign-in requests right now. Please try again later.',
  // Network and browser
  'auth/network-request-failed': 'Network error. Check your connection.',
  'auth/timeout': 'The request timed out. Check your connection and try again.',
  'auth/popup-blocked': 'Popup was blocked by your browser. Allow popups and try again.',
  'auth/popup-closed-by-user': 'Sign-in was cancelled.',
  'auth/cancelled-popup-request': 'Sign-in was cancelled.',
  'auth/operation-not-supported-in-this-environment':
    'Sign-in is not supported in this browser. Open StudiByte in Safari or Chrome and try again.',
  'auth/web-storage-unsupported':
    'Your browser is blocking storage. Turn off private browsing or allow cookies, then try again.',
  'auth/missing-initial-state':
    'Google sign-in could not finish in this browser. Open StudiByte in Safari or Chrome, or sign in with your email.',
  'auth/redirect-operation-pending': 'A sign-in is already in progress. Please wait a moment.',
  'auth/captcha-check-failed': 'Security check failed. Refresh the page and try again.',
  'auth/missing-recaptcha-token': 'Security check failed. Refresh the page and try again.',
  'auth/invalid-recaptcha-token': 'Security check failed. Refresh the page and try again.',
  // Server-side configuration problems: the student cannot fix these, so say so plainly
  'auth/operation-not-allowed': 'This sign-in method is not available right now. Please contact support.',
  'auth/admin-restricted-operation': 'Sign-ups are currently restricted. Please contact support.',
  'auth/unauthorized-domain': 'Sign-in is not available on this web address. Please contact support.',
  'auth/invalid-api-key': 'Sign-in is temporarily unavailable. Please contact support.',
  'auth/app-not-authorized': 'Sign-in is temporarily unavailable. Please contact support.',
  'auth/configuration-not-found': 'Sign-in is temporarily unavailable. Please contact support.',
  'auth/internal-error': 'Something went wrong on our side. Please try again in a moment.',
  // Firestore errors that can surface while signing in
  'permission-denied': 'We could not load your account data. Sign out, sign in again, or contact support.',
  unavailable: 'Network error. Check your connection.',
};

/** The Firebase error code ("auth/...", "permission-denied"), or '' when the error has none. */
function authErrorCode(e: unknown): string {
  const code = (e as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : '';
}

/**
 * Turns any error thrown during sign-in/sign-up into a message for the student.
 * The real cause is ALWAYS logged to the console, and an unrecognised error shows its
 * code so a report ("Ref: auth/xyz") points straight at the problem instead of a
 * generic dead end.
 */
function friendlyAuthError(e: unknown, action: string): string {
  const code = authErrorCode(e);
  const message = e instanceof Error ? e.message : typeof e === 'string' ? e : '';

  // Our own input checks (services/auth.ts) already carry a message written for students.
  if (code === 'app/validation' && message) return message;

  console.error(`[auth] ${action} failed`, { code, message, error: e });

  if (code && AUTH_MESSAGES[code]) return AUTH_MESSAGES[code];

  // Errors that carry no code: fetch failures, offline devices.
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  if (offline || /failed to fetch|networkerror|load failed|network request failed/i.test(message)) {
    return AUTH_MESSAGES['auth/network-request-failed'];
  }

  // Google API key restrictions arrive as "...requests-from-referer-<url>-are-blocked".
  if (/requests-from-referer|are-blocked/i.test(`${code} ${message}`)) {
    return AUTH_MESSAGES['auth/invalid-api-key'];
  }

  return `Something went wrong. Please try again. If it keeps happening, contact support and quote this code: ${code || 'no-code'}`;
}