'use client';
import { motion } from 'motion/react';
import { t } from '@/lib/i18n';

/** Full-screen brand loader shown while the session boots. */
export function Splash({ label }: { label?: string }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center overflow-hidden bg-ink-950">
      <div
        aria-hidden
        className="absolute size-[60vmax] animate-float rounded-full opacity-60 blur-3xl"
        style={{
          background:
            'radial-gradient(circle at 30% 30%, rgba(201,58,85,.35), transparent 60%), radial-gradient(circle at 70% 70%, rgba(217,130,74,.12), transparent 60%)',
        }}
      />
      <div className="relative flex flex-col items-center gap-6" role="status" aria-live="polite">
        <div className="relative size-20">
          <svg viewBox="0 0 80 80" className="absolute inset-0 animate-spin-slow">
            <defs>
              <linearGradient id="sp-ring" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#e0657c" />
                <stop offset="1" stopColor="#e0657c" stopOpacity="0" />
              </linearGradient>
            </defs>
            <circle cx="40" cy="40" r="37" fill="none" stroke="rgba(255,255,255,.05)" strokeWidth="2" />
            <circle
              cx="40"
              cy="40"
              r="37"
              fill="none"
              stroke="url(#sp-ring)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="120 400"
            />
          </svg>
          <div className="absolute inset-[14px] grid place-items-center rounded-2xl bg-gradient-to-br from-crimson-500 via-crimson-700 to-crimson-950 shadow-[0_0_40px_-6px_rgba(201,58,85,.7)]">
            <div className="flex items-end gap-[3px]">
              {[10, 16, 22].map((h, i) => (
                <motion.span
                  key={h}
                  className="w-[5px] rounded-full bg-white/90"
                  initial={{ height: 4 }}
                  animate={{ height: [4, h, 4] }}
                  transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.14, ease: 'easeInOut' }}
                />
              ))}
            </div>
          </div>
        </div>
        <motion.div
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="text-center"
        >
          <p className="text-lg font-bold tracking-[0.14em] text-white">{t('RAYZA')}<span className="text-crimson-400">.</span>
          </p>
          <p className="mt-1 text-xs tracking-[0.2em] text-zinc-500 uppercase">{label ?? t('Preparing your workspace')}</p>
        </motion.div>
      </div>
    </div>
  );
}

/** Compact inline spinner for buttons and small regions. */
export function Spinner({ className = 'size-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`${className} animate-spin`} aria-hidden>
      <circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" strokeOpacity=".2" strokeWidth="3" />
      <path d="M21.5 12a9.5 9.5 0 0 0-9.5-9.5" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
