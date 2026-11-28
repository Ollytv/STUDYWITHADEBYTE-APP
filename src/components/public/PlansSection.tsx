// src/components/public/PlansSection.tsx
//
// Free vs Premium comparison for the landing page. The lists mirror what the
// app actually enforces (see usePremium and the Cloud Functions): keep them in
// sync if you move a feature between plans.

import { motion } from 'framer-motion';
import { ArrowRight, Check, Crown } from 'lucide-react';

const FREE_FEATURES = [
  'Smart timetable and class reminders',
  'Attendance tracking with warnings',
  'GPA and CGPA calculator (3.0, 4.0 and 5.0 scales)',
  'Assignment manager and study timer',
  'Notes and links in Course Materials',
  'Exam prep, flashcards and Campus Pulse news',
  'Budget planner',
  'Join study squads, accept chat requests and reply to messages',
];

const PREMIUM_FEATURES = [
  'Everything in Free',
  'AI Study Assistant powered by Gemini',
  'Upload PDFs and images to Course Materials',
  'Start new chats with classmates by username',
  'Create study groups and invite friends',
];

function PlanItem({ children, accent }: { children: string; accent: string }) {
  return (
    <li className="flex gap-2.5 text-xs text-dark-300 font-body leading-relaxed">
      <Check size={14} className="flex-shrink-0 mt-0.5" style={{ color: accent }} aria-hidden="true" />
      <span>{children}</span>
    </li>
  );
}

export default function PlansSection({ onGetStarted }: { onGetStarted: () => void }) {
  return (
    <section id="plans" className="px-5 py-16 max-w-2xl mx-auto" aria-labelledby="plans-heading">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-4 h-px bg-green-500" />
        <span className="text-[10px] font-black text-green-500 uppercase tracking-[0.2em]">Plans</span>
      </div>
      <h2 id="plans-heading" className="text-2xl font-black text-white font-display mb-2" style={{ letterSpacing: '-0.8px' }}>
        Start free. Upgrade when you want more.
      </h2>
      <p className="text-sm text-dark-400 font-body mb-8 leading-relaxed">
        The tools that run your semester are free. Premium adds the AI tutor, file uploads and starting
        conversations with classmates, and every new account can try it free for 7 days.
      </p>

      <div className="grid sm:grid-cols-2 gap-4">
        {/* Free */}
        <motion.div
          className="p-5 rounded-3xl bg-dark-900/60 border border-white/8 flex flex-col"
          initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          <p className="text-xs font-black text-dark-300 uppercase tracking-widest mb-3">Free</p>
          <p className="text-3xl font-black text-white font-display mb-1">₦0</p>
          <p className="text-xs text-dark-500 font-body mb-5">Free for as long as you like</p>
          <ul className="space-y-2.5 mb-6 flex-1">
            {FREE_FEATURES.map(f => <PlanItem key={f} accent="#4ade80">{f}</PlanItem>)}
          </ul>
          <button
            onClick={onGetStarted}
            className="w-full py-3 rounded-2xl text-sm font-bold text-white border border-white/15 touch-manipulation active:scale-[0.97] transition-transform"
          >
            Create free account
          </button>
        </motion.div>

        {/* Premium */}
        <motion.div
          className="relative p-5 rounded-3xl flex flex-col overflow-hidden"
          style={{
            background: 'linear-gradient(160deg, rgba(34,197,94,0.14), rgba(168,85,247,0.08))',
            border: '1px solid rgba(34,197,94,0.35)',
            boxShadow: '0 20px 50px -24px rgba(34,197,94,0.45)',
          }}
          initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}
          transition={{ delay: 0.08, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="absolute -top-10 -right-10 w-32 h-32 rounded-full opacity-20 pointer-events-none"
            style={{ background: 'radial-gradient(circle, #22c55e, transparent 70%)' }} />
          <div className="relative flex items-center justify-between mb-3">
            <p className="flex items-center gap-1.5 text-xs font-black text-green-400 uppercase tracking-widest">
              <Crown size={13} aria-hidden="true" /> Premium
            </p>
            <span className="text-[9px] font-black text-dark-950 bg-green-400 px-2 py-1 rounded-full uppercase tracking-wider">
              7-day free trial
            </span>
          </div>
          <p className="relative text-3xl font-black text-white font-display mb-1">
            ₦999 <span className="text-sm font-semibold text-dark-400">/ month</span>
          </p>
          <p className="relative text-xs text-dark-400 font-body mb-5">Paid in naira, month by month</p>
          <ul className="relative space-y-2.5 mb-6 flex-1">
            {PREMIUM_FEATURES.map(f => <PlanItem key={f} accent="#22c55e">{f}</PlanItem>)}
          </ul>
          <button
            onClick={onGetStarted}
            className="relative w-full flex items-center justify-center gap-2 py-3 rounded-2xl text-sm font-bold text-dark-950 touch-manipulation active:scale-[0.97] transition-transform"
            style={{ background: 'linear-gradient(135deg, #22c55e, #16a34a)' }}
          >
            Start your 7-day free trial <ArrowRight size={15} aria-hidden="true" />
          </button>
        </motion.div>
      </div>

      <p className="text-[11px] text-dark-500 font-body mt-4 leading-relaxed">
        Create a free account, verify your email, then start the trial from the Premium page. Premium is paid
        each month only when you choose to, and it does not renew automatically.
      </p>
    </section>
  );
}
