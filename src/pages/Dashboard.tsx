import { motion, AnimatePresence } from 'framer-motion';
import { CalendarDays, AlertTriangle, Clock, Plus, TrendingUp, FileText, Timer, ClipboardList, Zap, ChevronRight, BookOpen, Bell, X, Target, Users, QrCode } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../hooks/useStore';
import { ClassCard } from '../components/timetable/ClassCard';
import { ProgressRing } from '../components/ui/ProgressRing';
import { Button } from '../components/ui/Button';
import { NotificationCenter } from '../components/ui/NotificationCenter';
import { subscribeUnreadCount } from '../services/notificationCenter';
import { getCurrentDayName, sortClassesByTime, formatCountdown, getMinutesUntilClass, isClassNow } from '../utils/time';
import { calculateGPA, getGPAClass, normaliseGPA } from '../utils/gpa';
import { DEFAULT_CGPA_SCALE, CgpaScale, Exam, DailyByte } from '../types';
// add import
import { useNavigate } from 'react-router-dom';
import { ROUTES } from '../routes';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db, auth } from '../services/firebase';
import { TodaysBytes } from '../components/TodaysBytes';
import MessagesButton from '../components/MessagesButton';
import { CampusPulseCard } from '../components/news/CampusPulseCard';
import { setByteCompleted } from '../services/examService';
import { localDateISO } from '../utils/localDate';

// NOTE: still the UTC date on purpose. Daily Bytes dates come from
// generateDailyBytes (examScheduler) and are validated server-side, so this
// must change together with them, not on its own.
function todayISO(): string {
  return new Date().toISOString().split('T')[0];
}

// ── Greeting ────────────────────────────────────────────────────────────
// Uses the user's own device clock/timezone (getHours is local time), and keeps
// itself current so it never says "afternoon" at night in an app left open.
// Change GREETING_LATE_NIGHT to e.g. 'Still up?' if you prefer a different tone.
const GREETING_LATE_NIGHT = 'Good night';

function greetingFor(hour: number): string {
  if (hour >= 5  && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  if (hour >= 17 && hour < 22) return 'Good evening';
  return GREETING_LATE_NIGHT; // 22:00 – 04:59
}

function useGreeting(): string {
  const [greeting, setGreeting] = useState(() => greetingFor(new Date().getHours()));

  useEffect(() => {
    const update = () => setGreeting(greetingFor(new Date().getHours()));
    update();
    const id = window.setInterval(update, 60_000);
    const onVisible = () => { if (document.visibilityState === 'visible') update(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', update);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', update);
    };
  }, []);

  return greeting;
}

const MOTIVATIONS = [
  { text: "Keep pushing — your future self will thank you!", emoji: "🚀" },
  { text: "Consistency beats perfection. Show up today!", emoji: "🔥" },
  { text: "Every class attended is an investment in your future.", emoji: "⚡" },
  { text: "One step closer to graduation. Keep going!", emoji: "💪" },
  { text: "Study hard, shine bright — the best is yet to come!", emoji: "🌟" },
  { text: "Small daily progress leads to massive results.", emoji: "🎯" },
  { text: "Your dedication today shapes your tomorrow.", emoji: "✨" },
];

const stagger = {
  container: { animate: { transition: { staggerChildren: 0.07 } } },
  item: {
    initial: { opacity: 0, y: 20 },
    animate: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 28 } },
  },
};

// destructure — remove setActiveTab, add navigate
export default function Dashboard() {
  const { classes, profile, assignments, gpaCourses, studySessions,
    setShowAddClass, markAttendance, setEditingClass,
    activeSemester, activeAcademicYear } = useStore();
  const navigate = useNavigate();

  // Resolve school scale — falls back to 5.0 for users who pre-date this feature
  const scale: CgpaScale = profile?.cgpaScale ?? DEFAULT_CGPA_SCALE;

  const [showNotifications, setShowNotifications] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => subscribeUnreadCount(setUnreadCount), []);

  // ── Today's Bytes (Smart Exam Prep) ──────────────────────────────────────
  const uid = auth.currentUser?.uid;
  const [exams, setExams] = useState<Exam[]>([]);
  const [todaysBytes, setTodaysBytes] = useState<DailyByte[]>([]);
  const [bytesLoading, setBytesLoading] = useState(true);

  useEffect(() => {
    if (!uid) return;
    const unsub = onSnapshot(collection(db, 'users', uid, 'exams'), (snap) => {
      setExams(snap.docs.map((d) => d.data() as Exam));
    });
    return unsub;
  }, [uid]);

  useEffect(() => {
    if (!uid) return;
    const q = query(collection(db, 'users', uid, 'dailyBytes'), where('date', '==', todayISO()));
    const unsub = onSnapshot(q, (snap) => {
      setTodaysBytes(snap.docs.map((d) => d.data() as DailyByte));
      setBytesLoading(false);
    });
    return unsub;
  }, [uid]);

  const today = getCurrentDayName();
  const todayClasses = useMemo(() =>
    sortClassesByTime(classes.filter(c =>
      c.day === today && c.semester === activeSemester && c.academicYear === activeAcademicYear
    )) as typeof classes,
    [classes, today, activeSemester, activeAcademicYear]);

  const semClasses = useMemo(() =>
    classes.filter(c => c.semester === activeSemester && c.academicYear === activeAcademicYear),
    [classes, activeSemester, activeAcademicYear]);

  const stats = useMemo(() => {
    const totalHeld     = semClasses.reduce((s, c) => s + c.totalClassesHeld, 0);
    const totalAttended = semClasses.reduce((s, c) => s + c.totalClassesAttended, 0);
    const overallAttendance = totalHeld > 0 ? Math.round((totalAttended / totalHeld) * 100) : 0;
    const atRisk = semClasses.filter(c => c.totalClassesHeld > 3 && c.attendancePercentage < 75).length;
    return { totalClasses: semClasses.length, totalAttended, totalHeld, overallAttendance, atRisk };
  }, [semClasses]);

  const nextClass = useMemo(() =>
    todayClasses.filter(c => getMinutesUntilClass(c.startTime) > 0)[0] || null,
    [todayClasses]);

  const semGPACourses = useMemo(() =>
    gpaCourses.filter(c => c.semester === activeSemester && c.academicYear === activeAcademicYear),
    [gpaCourses, activeSemester, activeAcademicYear]);

  const rawGpa   = useMemo(() => calculateGPA(semGPACourses), [semGPACourses]);
  const gpa      = normaliseGPA(rawGpa, scale);
  const gpaClass = getGPAClass(gpa, scale);

  const pendingAssignments = useMemo(() =>
    assignments.filter(a => !a.completed && a.semester === activeSemester && a.academicYear === activeAcademicYear).length,
    [assignments, activeSemester, activeAcademicYear]);

  const todayStudyMins = useMemo(() => {
    const d = localDateISO(); // matches how Timer saves session dates
    return studySessions.filter(s => s.date === d && s.type === 'study').reduce((sum, s) => sum + s.duration, 0);
  }, [studySessions]);

  const motivation = MOTIVATIONS[new Date().getDay() % MOTIVATIONS.length];
  const initials   = profile?.fullName?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || 'S';
  const firstName  = profile?.fullName?.split(' ')[0] || null;
  const greeting   = useGreeting();

  return (
    <div className="min-h-screen bg-surface-base pb-28">

      {/* ── STICKY HERO HEADER ──────────────────────────────────────────── */}
      <div className="sticky top-0 z-30 backdrop-blur-2xl" style={{ background: 'var(--nav-bg)' }}>
      <div className="relative overflow-hidden">
        {/* Gradient background */}
        <div className="absolute inset-0"
          style={{ background: 'linear-gradient(160deg, rgba(34,197,94,0.18) 0%, rgba(5,150,105,0.08) 40%, transparent 70%)' }}
        />
        {/* Decorative circle */}
        <div className="absolute -top-16 -right-16 w-56 h-56 rounded-full"
          style={{ background: 'radial-gradient(circle, rgba(34,197,94,0.12) 0%, transparent 70%)' }}
        />

        <div className="relative px-5 pt-14 pb-6">
          <div className="flex items-center justify-between">
            <div>
              <motion.p
                className="text-xs font-medium text-green-400/80 uppercase tracking-widest mb-1"
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.1 }}
              >
                {greeting} 👋
              </motion.p>
              <motion.h1
                className="text-2xl font-black text-content-primary"
                style={{ fontFamily: 'Georgia, serif', letterSpacing: '-0.5px' }}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.15 }}
              >
                {firstName ? firstName : 'StudyWithAdebyte'}
              </motion.h1>
              <motion.p
                className="text-xs text-content-secondary mt-0.5"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.2 }}
              >
                {profile?.department
                  ? `${profile.department} • ${profile.programLevel}`
                  : `${activeSemester} Semester`}
              </motion.p>
            </div>

            <div className="flex items-center gap-3">
              {/* Messages */}
              <MessagesButton />

              {/* Notification bell */}
              <motion.button
                onClick={() => setShowNotifications(true)}
                className="relative w-11 h-11 rounded-2xl flex items-center justify-center flex-shrink-0"
                style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)' }}
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.18, type: 'spring', stiffness: 300 }}
                whileTap={{ scale: 0.9 }}
                aria-label="Notifications"
              >
                <Bell size={18} className="text-content-secondary" />
                {unreadCount > 0 && (
                  <span
                    className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center text-[9px] font-black text-dark-950"
                    style={{ background: '#4ade80' }}
                  >
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </motion.button>

              {/* Avatar */}
              <motion.button
                // line 162
                onClick={() => navigate(ROUTES.app.settings)}
                className="relative flex-shrink-0"
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.2, type: 'spring', stiffness: 300 }}
                whileTap={{ scale: 0.9 }}
              >
                {/* Pulse ring */}
                <motion.div
                  className="absolute inset-0 rounded-2xl border-2 border-green-400/40"
                  animate={{ scale: [1, 1.12, 1], opacity: [0.6, 0, 0.6] }}
                  transition={{ duration: 2.5, repeat: Infinity }}
                />
                <div className="w-14 h-14 rounded-2xl overflow-hidden border-2 border-green-500/50">
                  {profile?.avatar ? (
                    <img src={profile.avatar} alt="avatar" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center"
                      style={{ background: 'linear-gradient(135deg, #22c55e, #065f46)' }}>
                      <span className="text-base font-black text-white">{initials}</span>
                    </div>
                  )}
                </div>
                {/* Online indicator */}
                <div className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-green-400 border-2" style={{ borderColor: 'var(--bg-base)' }} />
              </motion.button>
            </div>
          </div>
        </div>
      </div>
      </div>

      {/* ── MOTIVATION BANNER ────────────────────────────────────────────── */}
      <motion.div
        className="mx-5 mb-5 rounded-2xl overflow-hidden relative"
        style={{ background: 'linear-gradient(135deg, rgba(34,197,94,0.15), rgba(5,150,105,0.08))', border: '1px solid rgba(34,197,94,0.2)' }}
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.25, type: 'spring', stiffness: 300 }}
      >
        <div className="absolute right-0 top-0 bottom-0 flex items-center pr-4 text-4xl opacity-20">
          {motivation.emoji}
        </div>
        <div className="p-4 pr-14">
          <div className="flex items-center gap-1.5 mb-1">
            <Zap size={11} className="text-green-400" />
            <span className="text-[10px] font-bold text-green-400 uppercase tracking-widest">Daily Motivation</span>
          </div>
          <p className="text-sm font-medium text-content-primary leading-relaxed">{motivation.text}</p>
        </div>
      </motion.div>

      {/* ── STATS GRID ───────────────────────────────────────────────────── */}
      <motion.div className="px-5 mb-5"
        variants={stagger.container}
        initial="initial"
        animate="animate"
      >
        {/* Main attendance card */}
        <motion.div variants={stagger.item}
          className="rounded-2xl p-5 mb-3 relative overflow-hidden"
          style={{ background: 'linear-gradient(135deg, #1a2e1a, #0f1f10)', border: '1px solid rgba(34,197,94,0.25)' }}
        >
          {/* Background decoration */}
          <div className="absolute right-0 top-0 w-32 h-32 rounded-full opacity-20"
            style={{ background: 'radial-gradient(circle, #22c55e, transparent)', transform: 'translate(30%, -30%)' }}
          />
          <div className="flex items-center gap-4">
            <ProgressRing percentage={stats.overallAttendance} size={72} strokeWidth={6} color="#22c55e">
              <span className="text-sm font-black text-white">{stats.overallAttendance}%</span>
            </ProgressRing>
            <div className="flex-1">
              <p className="text-xs text-green-400/70 font-medium uppercase tracking-wider mb-0.5">Attendance Rate</p>
              <p className="text-3xl font-black text-white" style={{ fontFamily: 'Georgia, serif', letterSpacing: '-1px' }}>
                {stats.overallAttendance}<span className="text-lg text-green-400/60">%</span>
              </p>
              <p className="text-xs text-dark-400 mt-0.5">{stats.totalAttended}/{stats.totalHeld} classes attended</p>
            </div>
            {semGPACourses.length > 0 && (
              <div className="text-right">
                <p className="text-xs text-dark-400 mb-0.5">GPA</p>
                <p className="text-2xl font-black" style={{ color: gpaClass.color, fontFamily: 'Georgia, serif' }}>
                  {gpa.toFixed(2)}
                </p>
                <p className="text-[10px] font-bold" style={{ color: gpaClass.color }}>{gpaClass.label}</p>
              </div>
            )}
          </div>
        </motion.div>

        {/* 4 mini stat cards */}
        <div className="grid grid-cols-2 gap-3">
          {[
            { label: 'Courses',      value: stats.totalClasses,   icon: CalendarDays,  color: '#60a5fa', bg: 'rgba(96,165,250,0.1)',  border: 'rgba(96,165,250,0.2)',  sub: 'enrolled' },
            { label: 'Due Tasks',    value: pendingAssignments,   icon: ClipboardList, color: '#c084fc', bg: 'rgba(192,132,252,0.1)', border: 'rgba(192,132,252,0.2)', sub: 'pending' },
            { label: 'Study Today',  value: `${todayStudyMins}m`, icon: Timer,         color: '#fb923c', bg: 'rgba(251,146,60,0.1)',  border: 'rgba(251,146,60,0.2)',  sub: 'minutes' },
            { label: 'At Risk',      value: stats.atRisk,         icon: AlertTriangle, color: '#f87171', bg: 'rgba(248,113,113,0.1)', border: 'rgba(248,113,113,0.2)', sub: 'below 75%' },
          ].map((s, i) => (
            <motion.div key={s.label} variants={stagger.item}
              className="rounded-2xl p-4 relative overflow-hidden"
              style={{ background: s.bg, border: `1px solid ${s.border}` }}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="w-8 h-8 rounded-xl flex items-center justify-center"
                  style={{ background: `${s.color}20` }}>
                  <s.icon size={16} style={{ color: s.color }} />
                </div>
                <span className="text-[9px] font-bold uppercase tracking-wider" style={{ color: `${s.color}99` }}>
                  {s.sub}
                </span>
              </div>
              <p className="text-2xl font-black text-content-primary" style={{ fontFamily: 'Georgia, serif' }}>{s.value}</p>
              <p className="text-xs mt-0.5" style={{ color: `${s.color}aa` }}>{s.label}</p>
            </motion.div>
          ))}
        </div>
      </motion.div>

      {/* ── NEXT CLASS CARD ──────────────────────────────────────────────── */}
      <AnimatePresence>
        {nextClass && (
          <motion.div
            className="mx-5 mb-5 rounded-2xl p-4 relative overflow-hidden"
            style={{ background: 'linear-gradient(135deg, rgba(34,197,94,0.12), rgba(5,150,105,0.06))', border: '1px solid rgba(34,197,94,0.25)' }}
            initial={{ opacity: 0, y: 15, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ delay: 0.35, type: 'spring', stiffness: 300 }}
          >
            {/* Pulsing dot */}
            <div className="absolute top-4 right-4">
              <motion.div className="w-2.5 h-2.5 rounded-full bg-green-400"
                animate={{ scale: [1, 1.4, 1], opacity: [1, 0.4, 1] }}
                transition={{ duration: 1.5, repeat: Infinity }}
              />
            </div>

            <div className="flex items-center gap-2 mb-2">
              <Clock size={12} className="text-green-400" />
              <span className="text-[10px] font-black text-green-400 uppercase tracking-widest">
                {isClassNow(nextClass.startTime, nextClass.endTime) ? '● Happening Now' : 'Next Class'}
              </span>
            </div>
            <p className="text-base font-bold text-content-primary mb-0.5">{nextClass.courseName}</p>
            <p className="text-xs text-content-secondary">{nextClass.venue} • {nextClass.startTime} – {nextClass.endTime}</p>
            {!isClassNow(nextClass.startTime, nextClass.endTime) && (
              <div className="mt-2 flex items-baseline gap-1.5">
                <span className="text-3xl font-black text-green-400" style={{ fontFamily: 'Georgia, serif' }}>
                  {formatCountdown(getMinutesUntilClass(nextClass.startTime))}
                </span>
                <span className="text-sm text-content-secondary">away</span>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── TODAY'S BYTES (Smart Exam Prep) ──────────────────────────────── */}
      <TodaysBytes
        bytes={todaysBytes}
        exams={exams}
        loading={bytesLoading}
        onToggleComplete={(byteId, completed) => setByteCompleted(byteId, completed)}
      />

      {/* ── TODAY'S CLASSES ──────────────────────────────────────────────── */}
      <div className="px-5 mb-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-base font-black text-content-primary" style={{ fontFamily: 'Georgia, serif' }}>Today's Classes</h2>
            <p className="text-xs text-content-muted">{today} · {todayClasses.length} scheduled</p>
          </div>
         
          <button onClick={() => navigate(ROUTES.app.timetable)}
            className="flex items-center gap-1 text-xs font-semibold text-green-400 touch-manipulation">
            View all <ChevronRight size={13} />
          </button>
        </div>

        {todayClasses.length === 0 ? (
          <motion.div
            className="rounded-2xl p-6 text-center"
            style={{ background: 'var(--bg-surface)', border: '1px dashed var(--border-strong)' }}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }}
          >
            <div className="text-3xl mb-2">🎉</div>
            <p className="text-sm text-content-secondary mb-3">No classes today — enjoy your break!</p>
            <button
              onClick={() => setShowAddClass(true)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-green-400 border border-green-500/30 px-3 py-2 rounded-xl touch-manipulation"
            >
              <Plus size={12} /> Add a class
            </button>
          </motion.div>
        ) : (
          <div className="space-y-3">
            {todayClasses.map((cls, i) => (
              <motion.div key={cls.id}
                initial={{ opacity: 0, x: -15 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.05 * i, type: 'spring', stiffness: 300 }}
              >
                <ClassCard cls={cls} index={i}
                  onEdit={c => { setEditingClass(c); setShowAddClass(true); }}
                  onMarkAttendance={(id, attended) => markAttendance(id, attended)}
                />
              </motion.div>
            ))}
          </div>
        )}
      </div>

      {/* ── CAMPUS PULSE (education news) ─────────────────────────────────── */}
      <div className="px-5 mb-5">
        <CampusPulseCard onSeeAll={() => navigate(ROUTES.app.news)} />
      </div>

      {/* ── SCAN CLASS QR ─────────────────────────────────────────────────── */}
      <div className="px-5 mb-5">
        <motion.button
          onClick={() => navigate(ROUTES.app.qrScan)}
          className="w-full rounded-2xl p-4 flex items-center gap-4 touch-manipulation text-left relative overflow-hidden"
          style={{ background: 'linear-gradient(135deg, rgba(34,197,94,0.18), rgba(5,150,105,0.08))', border: '1px solid rgba(34,197,94,0.3)' }}
          whileTap={{ scale: 0.98 }}
          aria-label="Scan class QR code to check in"
        >
          <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0" style={{ background: 'rgba(34,197,94,0.2)' }}>
            <QrCode size={22} className="text-green-400" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-black text-content-primary">Scan Class QR</p>
            <p className="text-xs text-content-secondary mt-0.5">Check in to class and get a verified receipt</p>
          </div>
          <ChevronRight size={18} className="text-green-400 shrink-0" />
        </motion.button>
      </div>

      {/* ── QUICK ACCESS ─────────────────────────────────────────────────── */}
      <div className="px-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-black text-content-primary" style={{ fontFamily: 'Georgia, serif' }}>Quick Access</h2>
          <BookOpen size={14} className="text-content-muted" />
        </div>
        <div className="grid grid-cols-2 gap-3 pb-2">
          {[
            // lines 371–374
            { label: 'Add Class',   icon: Plus,       action: () => { navigate(ROUTES.app.timetable); setShowAddClass(true); }, color: '#22c55e', bg: 'rgba(34,197,94,0.1)',   border: 'rgba(34,197,94,0.2)' },
            { label: 'GPA Tracker', icon: TrendingUp, action: () => navigate(ROUTES.app.gpa),         color: '#fbbf24', bg: 'rgba(251,191,36,0.1)',  border: 'rgba(251,191,36,0.2)' },
            { label: 'Assignments', icon: FileText,   action: () => navigate(ROUTES.app.assignments), color: '#c084fc', bg: 'rgba(192,132,252,0.1)', border: 'rgba(192,132,252,0.2)' },
            { label: 'Study Timer', icon: Timer,      action: () => navigate(ROUTES.app.timer),       color: '#fb923c', bg: 'rgba(251,146,60,0.1)',  border: 'rgba(251,146,60,0.2)' },
            { label: 'Exam Prep',   icon: Target,     action: () => navigate(ROUTES.app.examPrep),    color: '#38bdf8', bg: 'rgba(56,189,248,0.1)',  border: 'rgba(56,189,248,0.2)' },
            { label: 'Study Squad', icon: Users,      action: () => navigate(ROUTES.app.squads),      color: '#f472b6', bg: 'rgba(244,114,182,0.1)', border: 'rgba(244,114,182,0.2)' },
          ].map((item, i) => (
            <motion.button key={item.label} onClick={item.action}
              className="rounded-2xl p-4 flex flex-col items-start gap-3 touch-manipulation text-left relative overflow-hidden"
              style={{ background: item.bg, border: `1px solid ${item.border}` }}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 + i * 0.07, type: 'spring', stiffness: 300 }}
              whileTap={{ scale: 0.95 }}
            >
              {/* Corner decoration */}
              <div className="absolute -top-4 -right-4 w-12 h-12 rounded-full opacity-20"
                style={{ background: item.color }} />
              <div className="w-9 h-9 rounded-xl flex items-center justify-center"
                style={{ background: `${item.color}25` }}>
                <item.icon size={18} style={{ color: item.color }} />
              </div>
              <p className="text-sm font-bold text-content-primary">{item.label}</p>
            </motion.button>
          ))}
        </div>
      </div>

      {/* ── NOTIFICATION CENTER OVERLAY ──────────────────────────────────── */}
      <AnimatePresence>
        {showNotifications && (
          <motion.div
            className="fixed inset-0 z-[80] flex justify-end"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              className="absolute inset-0"
              style={{ background: 'rgba(5,8,10,0.75)' }}
              onClick={() => setShowNotifications(false)}
            />
            <motion.div
              className="relative w-full max-w-sm h-full overflow-y-auto px-4 pt-safe pb-6"
              style={{ background: 'var(--bg-elevated)', borderLeft: '1px solid var(--border-color)' }}
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 380, damping: 34 }}
            >
              <div className="flex items-center justify-end pt-4 pb-2">
                <button
                  onClick={() => setShowNotifications(false)}
                  className="w-8 h-8 rounded-xl bg-surface-card border border-line-subtle flex items-center justify-center text-content-secondary"
                  aria-label="Close notifications"
                >
                  <X size={14} />
                </button>
              </div>
              <NotificationCenter />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}