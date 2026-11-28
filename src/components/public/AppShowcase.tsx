// src/components/public/AppShowcase.tsx
//
// "See it in action" section for the landing page. The phones are built from
// plain HTML/CSS (no image files), so they stay sharp on every screen, add no
// download weight and their captions remain real, crawlable text. The screens
// are decorative (aria-hidden) and use example data.

import { motion } from 'framer-motion';
import { Bell, Brain, Flame, Medal, Send } from 'lucide-react';
import type { ReactNode } from 'react';

const RING_RADIUS = 26;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;

/** Phone frame with a notch. The content area is fixed-height so every phone lines up. */
function Phone({ children }: { children: ReactNode }) {
  return (
    <div
      aria-hidden="true"
      className="relative rounded-[2rem] p-[6px]"
      style={{
        background: 'linear-gradient(160deg, #303030, #0d0d0d)',
        border: '1px solid rgba(255,255,255,0.14)',
        boxShadow: '0 28px 60px -22px rgba(34,197,94,0.30), 0 12px 30px rgba(0,0,0,0.65)',
      }}
    >
      <div className="relative rounded-[1.65rem] overflow-hidden bg-dark-950" style={{ height: 430 }}>
        <div className="absolute top-1.5 left-1/2 -translate-x-1/2 w-16 h-[15px] rounded-full bg-black z-10" />
        <div className="absolute inset-0 pointer-events-none"
          style={{ background: 'radial-gradient(circle at 85% 100%, rgba(34,197,94,0.14), transparent 60%)' }} />
        <div className="relative h-full px-3 pt-8 pb-3 flex flex-col">{children}</div>
      </div>
    </div>
  );
}

function StatusBar() {
  return (
    <div className="absolute top-2 left-4 right-4 flex items-center justify-between text-[8px] font-semibold text-dark-300 z-10">
      <span>9:41</span>
      <span>5G</span>
    </div>
  );
}

// ── Screen 1: home dashboard ────────────────────────────────────────────────
function DashboardScreen() {
  const attendance = 0.87;
  return (
    <>
      <StatusBar />
      <p className="text-[8px] font-bold tracking-[0.18em] text-green-400">GOOD MORNING 👋</p>
      <p className="text-lg font-black text-white font-display leading-tight">Ada</p>
      <p className="text-[9px] text-dark-400 mb-3">Computer Science • Year 3</p>

      <div className="rounded-2xl p-3 mb-2 flex items-center gap-3"
        style={{ background: 'linear-gradient(135deg, rgba(34,197,94,0.16), rgba(34,197,94,0.05))', border: '1px solid rgba(34,197,94,0.22)' }}>
        <div className="relative w-[62px] h-[62px] flex-shrink-0">
          <svg viewBox="0 0 64 64" className="w-full h-full -rotate-90">
            <circle cx="32" cy="32" r={RING_RADIUS} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="6" />
            <circle cx="32" cy="32" r={RING_RADIUS} fill="none" stroke="#22c55e" strokeWidth="6" strokeLinecap="round"
              strokeDasharray={`${attendance * RING_LENGTH} ${RING_LENGTH}`} />
          </svg>
          <span className="absolute inset-0 flex items-center justify-center text-[11px] font-black text-white">87%</span>
        </div>
        <div className="min-w-0">
          <p className="text-[8px] font-bold tracking-wider text-dark-400 uppercase">Attendance</p>
          <p className="text-[10px] text-dark-300">13/15 classes attended</p>
          <p className="text-[8px] font-bold tracking-wider text-dark-400 uppercase mt-1.5">GPA</p>
          <p className="text-base font-black leading-none" style={{ color: '#4ade80' }}>4.62</p>
          <p className="text-[8px] font-semibold" style={{ color: '#4ade80' }}>First Class</p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 mb-2">
        <div className="rounded-2xl p-2.5" style={{ background: 'rgba(96,165,250,0.08)', border: '1px solid rgba(96,165,250,0.18)' }}>
          <p className="text-[8px] font-bold tracking-wider text-blue-300 uppercase">Enrolled</p>
          <p className="text-xl font-black text-white font-display">9</p>
          <p className="text-[9px] text-blue-300">Courses</p>
        </div>
        <div className="rounded-2xl p-2.5" style={{ background: 'rgba(168,85,247,0.08)', border: '1px solid rgba(168,85,247,0.18)' }}>
          <p className="text-[8px] font-bold tracking-wider text-purple-300 uppercase">Pending</p>
          <p className="text-xl font-black text-white font-display">3</p>
          <p className="text-[9px] text-purple-300">Due tasks</p>
        </div>
      </div>

      <div className="rounded-2xl p-2.5 flex items-center gap-2.5" style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
        <div className="w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(248,113,113,0.12)' }}>
          <Bell size={14} className="text-red-400" />
        </div>
        <div className="min-w-0">
          <p className="text-[8px] font-bold tracking-wider text-dark-400 uppercase">Next class · 10:00 AM</p>
          <p className="text-[11px] font-bold text-white truncate">CSC 301 · Data Structures</p>
          <p className="text-[9px] text-dark-400">Lecture Theatre 2</p>
        </div>
      </div>
    </>
  );
}

// ── Screen 2: AI study assistant ────────────────────────────────────────────
function AiScreen() {
  return (
    <>
      <StatusBar />
      <div className="flex items-center gap-2 pb-2 mb-2 border-b border-white/8">
        <div className="w-6 h-6 rounded-lg flex items-center justify-center" style={{ background: 'rgba(168,85,247,0.2)', border: '1px solid rgba(168,85,247,0.3)' }}>
          <Brain size={12} className="text-purple-300" />
        </div>
        <div>
          <p className="text-[11px] font-black text-white leading-none">AI Study Assistant</p>
          <p className="text-[8px] text-dark-400">Powered by Gemini</p>
        </div>
      </div>

      <div className="flex-1 space-y-2 overflow-hidden">
        <div className="flex justify-end">
          <p className="max-w-[82%] rounded-2xl rounded-tr-sm px-2.5 py-1.5 text-[10px] text-white"
            style={{ background: 'rgba(34,197,94,0.16)', border: '1px solid rgba(34,197,94,0.22)' }}>
            Explain Newton&apos;s second law with an example
          </p>
        </div>
        <div className="max-w-[90%] rounded-2xl rounded-tl-sm px-2.5 py-2 text-[10px] leading-relaxed text-dark-100"
          style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.09)' }}>
          <span className="font-bold text-white">F = ma.</span> The harder you push, the faster it
          accelerates; the heavier it is, the slower.
          <br />
          <span className="font-bold text-white">Example:</span> a 5 kg trolley pushed with 20 N
          accelerates at <span className="font-bold text-green-400">4 m/s²</span>.
        </div>
        <div className="flex justify-end">
          <p className="rounded-2xl rounded-tr-sm px-2.5 py-1.5 text-[10px] text-white"
            style={{ background: 'rgba(34,197,94,0.16)', border: '1px solid rgba(34,197,94,0.22)' }}>
            Quiz me on it
          </p>
        </div>
        <div className="max-w-[90%] rounded-2xl rounded-tl-sm px-2.5 py-2 text-[10px] leading-relaxed text-dark-100"
          style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.09)' }}>
          <span className="font-bold text-white">Q1.</span> What force gives a 2 kg object an
          acceleration of 3 m/s²?
        </div>
      </div>

      <div className="mt-2 flex items-center gap-2 rounded-2xl px-3 py-2" style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)' }}>
        <span className="flex-1 text-[9px] text-dark-500">Ask about your studies…</span>
        <Send size={12} className="text-green-400" />
      </div>
    </>
  );
}

// ── Screen 3: study squads ──────────────────────────────────────────────────
function SquadScreen() {
  const rows = [
    { rank: 1, name: 'Tola', minutes: 142, color: '#fbbf24' },
    { rank: 2, name: 'You', minutes: 128, color: '#22c55e', you: true },
    { rank: 3, name: 'Chidi', minutes: 95, color: '#c084fc' },
    { rank: 4, name: 'Amaka', minutes: 60, color: '#60a5fa' },
  ];
  return (
    <>
      <StatusBar />
      <p className="text-base font-black text-white font-display mb-2">Study Squads</p>
      <div className="rounded-2xl p-3 mb-3 flex items-center justify-between"
        style={{ background: 'linear-gradient(135deg, rgba(251,146,60,0.16), rgba(251,146,60,0.05))', border: '1px solid rgba(251,146,60,0.25)' }}>
        <div>
          <p className="text-[12px] font-black text-white">Night Owls</p>
          <p className="text-[9px] text-dark-400">5 members · goal 60 min a day</p>
        </div>
        <div className="text-right">
          <p className="flex items-center gap-1 justify-end text-lg font-black text-orange-400 leading-none">
            <Flame size={14} /> 12
          </p>
          <p className="text-[8px] text-orange-300">day streak</p>
        </div>
      </div>

      <p className="text-[8px] font-bold tracking-wider text-dark-400 uppercase mb-1.5">Today&apos;s leaderboard</p>
      <div className="space-y-1.5">
        {rows.map(r => (
          <div key={r.name} className="flex items-center gap-2 rounded-xl px-2.5 py-2"
            style={{
              background: r.you ? 'rgba(34,197,94,0.12)' : 'rgba(255,255,255,0.04)',
              border: `1px solid ${r.you ? 'rgba(34,197,94,0.3)' : 'rgba(255,255,255,0.07)'}`,
            }}>
            <span className="w-5 flex justify-center">
              {r.rank === 1 ? <Medal size={14} style={{ color: r.color }} /> : <span className="text-[10px] font-black text-dark-400">{r.rank}</span>}
            </span>
            <span className="w-6 h-6 rounded-full flex items-center justify-center text-[9px] font-black text-dark-950" style={{ background: r.color }}>
              {r.name[0]}
            </span>
            <span className="flex-1 text-[11px] font-bold text-white">{r.name}</span>
            <span className="text-[10px] font-bold text-dark-300">{r.minutes} min</span>
          </div>
        ))}
      </div>
      <div className="mt-auto rounded-xl py-2 text-center text-[10px] font-bold text-dark-950" style={{ background: '#22c55e' }}>
        Invite classmates
      </div>
    </>
  );
}

// ── Screen 4: flashcards ────────────────────────────────────────────────────
function FlashcardScreen() {
  return (
    <>
      <StatusBar />
      <p className="text-base font-black text-white font-display leading-tight">Smart Flashcards</p>
      <p className="text-[9px] text-dark-400 mb-3">14 cards due today · Remember more, review less</p>

      <div className="flex-1 rounded-2xl p-4 flex flex-col items-center justify-center text-center"
        style={{ background: 'linear-gradient(160deg, rgba(244,114,182,0.14), rgba(244,114,182,0.04))', border: '1px solid rgba(244,114,182,0.25)' }}>
        <p className="text-[8px] font-bold tracking-wider text-pink-300 uppercase mb-2">Biology · Question</p>
        <p className="text-[13px] font-black text-white leading-snug">What is the powerhouse of the cell, and what does it produce?</p>
        <p className="text-[9px] text-dark-400 mt-3">Tap to reveal the answer</p>
      </div>

      <div className="grid grid-cols-3 gap-1.5 mt-3">
        {[
          { label: 'Again', color: '#f87171' },
          { label: 'Good', color: '#22c55e' },
          { label: 'Easy', color: '#60a5fa' },
        ].map(b => (
          <div key={b.label} className="rounded-xl py-2 text-center text-[10px] font-bold"
            style={{ background: `${b.color}1f`, border: `1px solid ${b.color}40`, color: b.color }}>
            {b.label}
          </div>
        ))}
      </div>
    </>
  );
}

const SCREENS = [
  {
    title: 'Your day at a glance',
    caption: 'Attendance, GPA, due tasks and your next class, the moment you open the app.',
    screen: <DashboardScreen />,
  },
  {
    title: 'A tutor that never sleeps',
    caption: 'Ask the AI Study Assistant to explain a topic, then have it quiz you on it.',
    screen: <AiScreen />,
  },
  {
    title: 'Study together, stay consistent',
    caption: 'Join a squad, share a daily goal and keep the streak alive with your classmates.',
    screen: <SquadScreen />,
  },
  {
    title: 'Revise in minutes a day',
    caption: 'Flashcards made from your notes, with spaced repetition so you remember more.',
    screen: <FlashcardScreen />,
  },
];

export default function AppShowcase() {
  return (
    <section id="showcase" className="py-16 max-w-2xl mx-auto overflow-hidden" aria-labelledby="showcase-heading">
      <div className="px-5">
        <div className="flex items-center gap-2 mb-3">
          <div className="w-4 h-px bg-green-500" />
          <span className="text-[10px] font-black text-green-500 uppercase tracking-[0.2em]">See it in action</span>
        </div>
        <h2 id="showcase-heading" className="text-2xl font-black text-white font-display mb-2" style={{ letterSpacing: '-0.8px' }}>
          Your whole semester, in your pocket.
        </h2>
        <p className="text-sm text-dark-400 font-body mb-8 leading-relaxed">
          Open StudiByte and everything is already there: your classes, your grades, your deadlines and a study
          partner that is awake at any hour. Swipe to explore.
        </p>
      </div>

      <div className="flex gap-5 overflow-x-auto snap-x snap-mandatory px-5 pb-6 scrollbar-hide" style={{ scrollPaddingLeft: 20 }}>
        {SCREENS.map((s, i) => (
          <motion.figure
            key={s.title}
            className="snap-center flex-shrink-0 w-[220px] m-0"
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ delay: i * 0.08, duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          >
            <Phone>{s.screen}</Phone>
            <figcaption className="mt-4 px-1">
              <p className="text-sm font-bold text-white font-display mb-1">{s.title}</p>
              <p className="text-xs text-dark-400 font-body leading-relaxed">{s.caption}</p>
            </figcaption>
          </motion.figure>
        ))}
      </div>

      <p className="px-5 text-[10px] text-dark-600 font-body">Illustrative screens with example data.</p>
    </section>
  );
}
