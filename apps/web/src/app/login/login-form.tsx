'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import { LoginSchema, type LoginInput } from '@rayza/shared';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Boxes, Lock, ReceiptText, ShieldCheck, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { LangSwitch } from '@/components/ui/lang-switch';
import { Logo } from '@/components/ui/logo';
import { Spinner } from '@/components/ui/splash';
import { api, ApiError } from '@/lib/api';
import { t, tr } from '@/lib/i18n';

const DEMO = process.env.NEXT_PUBLIC_DEMO === '1';
const FEATURES = [
  { icon: Boxes, text: 'Multi-warehouse stock ledger with weighted-average costing' },
  { icon: ReceiptText, text: 'Oman VAT tax invoices, credit notes and VAT return' },
  { icon: Sparkles, text: 'Ask your ERP questions in plain language' },
  { icon: ShieldCheck, text: 'Role-based access and a tamper-evident audit trail' },
];

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<LoginInput>({
    resolver: zodResolver(LoginSchema),
    defaultValues: DEMO ? { email: 'admin@rayza.demo', password: 'Rayza-Demo-2026' } : undefined,
  });

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      await api('/auth/login', { method: 'POST', body: values });
      await qc.invalidateQueries({ queryKey: ['me'] });
      const next = params.get('next');
      router.replace(next?.startsWith('/') && !next.startsWith('//') ? next : '/dashboard');
    } catch (e) {
      setError(e instanceof ApiError ? tr(e.message) : t('Could not reach the server'));
    }
  });

  return (
    <div className="relative grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      {/* Brand panel */}
      <section className="surface-hero relative hidden overflow-hidden p-12 lg:flex lg:flex-col">
        <div aria-hidden className="absolute inset-0">
          <div className="absolute top-1/4 -start-24 size-[520px] animate-float rounded-full bg-crimson-600/25 blur-3xl" />
          <svg className="absolute top-[16%] end-0 w-[80%] opacity-70" viewBox="0 0 600 300" fill="none">
            <defs>
              <linearGradient id="lg-area" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="#c93a55" stopOpacity=".55" />
                <stop offset="1" stopColor="#c93a55" stopOpacity="0" />
              </linearGradient>
            </defs>
            <motion.path
              d="M0 240 C80 220 120 170 190 180 S300 120 360 130 S470 60 600 40 V300 H0Z"
              fill="url(#lg-area)"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 1.4, delay: 0.4 }}
            />
            <motion.path
              d="M0 240 C80 220 120 170 190 180 S300 120 360 130 S470 60 600 40"
              stroke="#f0a1ae"
              strokeWidth="2.5"
              strokeLinecap="round"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.8, ease: [0.16, 1, 0.3, 1] }}
            />
          </svg>
        </div>
        <Logo className="relative" />
        <div className="relative mt-auto max-w-lg">
          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
            className="text-5xl leading-[1.05] font-semibold tracking-tight text-white"
          >{t('Every unit, every rial,')} <span className="text-gradient">{t('accounted for.')}</span>
          </motion.h1>
          <ul className="mt-10 space-y-3.5">
            {FEATURES.map((f, i) => (
              <motion.li
                key={f.text}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.3 + i * 0.08, duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                className="flex items-center gap-3 text-sm text-zinc-300"
              >
                <span className="grid size-8 place-items-center rounded-lg bg-white/[0.06] ring-1 ring-white/10">
                  <f.icon className="size-4 text-crimson-200" />
                </span>
                {tr(f.text)}
              </motion.li>
            ))}
          </ul>
        </div>
      </section>

      {/* Form */}
      <section className="relative flex items-center justify-center px-6 py-12">
        <LangSwitch tone="dark" className="absolute end-5 top-5 z-10" />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-80 lg:hidden"
          style={{ background: 'radial-gradient(80% 70% at 50% 0%, rgba(173,37,64,.35), transparent 70%)' }}
        />
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full max-w-sm"
        >
          <Logo className="mb-10 lg:hidden" />
          <h2 className="text-2xl font-semibold tracking-tight text-white">{t('Welcome back')}</h2>
          <p className="mt-1.5 text-sm text-zinc-500">{t('Sign in to your workspace.')}</p>

          <form onSubmit={onSubmit} className="mt-8 space-y-4" noValidate>
            <div>
              <label htmlFor="email" className="label">{t('Work email')}</label>
              <input id="email" type="email" autoComplete="username" className="field" {...form.register('email')} />
              {form.formState.errors.email && (
                <p className="mt-1 text-xs text-danger">{tr(form.formState.errors.email.message)}</p>
              )}
            </div>
            <div>
              <label htmlFor="password" className="label">{t('Password')}</label>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                className="field"
                {...form.register('password')}
              />
            </div>
            {error && (
              <motion.p
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                role="alert"
                className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger ring-1 ring-danger/25"
              >
                {error}
              </motion.p>
            )}
            <button type="submit" disabled={form.formState.isSubmitting} className="btn-primary h-11 w-full text-[15px]">
              {form.formState.isSubmitting ? <Spinner /> : <>{t('Sign in')} <ArrowRight className='size-4 rtl:-scale-x-100' /></>}
            </button>
          </form>

          {DEMO && (
            <div className="surface mt-6 p-4 text-xs text-zinc-400">
              <p className="mb-1 font-medium text-zinc-200">{t('Demo workspace')}</p>{t(
              'Pre-filled with the demo administrator. This live demo is a read-only snapshot recorded from the real API: browse everything, writes are disabled.'
            )}</div>
          )}
          <p className="mt-8 flex items-center gap-1.5 text-xs text-zinc-600">
            <Lock className="size-3" /> {t('Sessions are HttpOnly, rotated and revocable.')}</p>
        </motion.div>
      </section>
    </div>
  );
}
