'use client';
import { ArrowLeft } from 'lucide-react';
import { motion } from 'motion/react';
import Link from 'next/link';
import { cn } from '@/lib/cn';
import { Card } from './card';
import { tr } from '@/lib/i18n';

export function DetailHeader({
  back,
  eyebrow,
  title,
  meta,
  badge,
  actions,
}: {
  back: { href: string; label: string };
  eyebrow?: React.ReactNode;
  title: React.ReactNode;
  meta?: React.ReactNode;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6">
      <Link href={back.href} className="mb-4 inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-crimson-300">
        <ArrowLeft className='size-3.5 rtl:-scale-x-100' /> {tr(back.label)}
      </Link>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          {eyebrow && <p className="mb-1 text-[11px] font-semibold tracking-[0.16em] text-crimson-300/80 uppercase">{eyebrow}</p>}
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-[28px]">{title}</h1>
            {badge}
          </div>
          {meta && <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-zinc-500">{meta}</div>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}

export function KeyValues({ items, className }: { items: [string, React.ReactNode][]; className?: string }) {
  return (
    <dl className={cn('divide-y divide-white/[0.04]', className)}>
      {items.map(([k, v]) => (
        <div key={k} className="flex items-start justify-between gap-4 py-2.5 text-sm">
          <dt className="text-zinc-500">{tr(k)}</dt>
          <dd className="text-end text-zinc-200">{typeof v === 'string' ? tr(v) : (v ?? '—')}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Document status progress: DRAFT → CONFIRMED → DELIVERED → INVOICED. */
export function Stepper({ steps, current, cancelled }: { steps: string[]; current: number; cancelled?: boolean }) {
  return (
    <Card className="mb-5 overflow-x-auto p-4 sm:p-5">
      <ol className="flex min-w-[520px] items-center">
        {steps.map((s, i) => {
          const done = i < current || (i === current && i === steps.length - 1);
          const active = i === current && !done;
          return (
            <li key={s} className="flex flex-1 items-center last:flex-none">
              <div className="flex items-center gap-2.5">
                <motion.span
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: i * 0.08 }}
                  className={cn(
                    'grid size-7 place-items-center rounded-full text-[11px] font-semibold ring-1',
                    cancelled
                      ? 'bg-danger/10 text-danger ring-danger/30'
                      : done
                        ? 'bg-gradient-to-br from-crimson-400 to-crimson-700 text-white ring-crimson-400/50 shadow-[0_0_14px_rgba(201,58,85,.5)]'
                        : active
                          ? 'bg-crimson-500/15 text-crimson-200 ring-crimson-400/60'
                          : 'bg-white/[0.03] text-zinc-600 ring-white/10',
                  )}
                >
                  {done && !cancelled ? '✓' : i + 1}
                </motion.span>
                <span className={cn('text-xs font-medium whitespace-nowrap', done || active ? 'text-zinc-200' : 'text-zinc-600')}>{tr(s)}</span>
              </div>
              {i < steps.length - 1 && (
                <div className="mx-3 h-px flex-1 overflow-hidden bg-white/[0.07]">
                  <motion.div
                    className="h-full bg-gradient-to-r from-crimson-400 to-crimson-600"
                    initial={{ width: 0 }}
                    animate={{ width: i < current && !cancelled ? '100%' : 0 }}
                    transition={{ delay: 0.15 + i * 0.12, duration: 0.6 }}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

export function SectionTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="mt-8 mb-3 flex items-center justify-between">
      <h2 className="text-sm font-semibold text-zinc-200">{children}</h2>
      {action}
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div aria-busy="true">
      <div className="skeleton mb-3 h-4 w-24" />
      <div className="skeleton mb-8 h-8 w-72" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-28 rounded-2xl" />)}
      </div>
      <div className="skeleton mt-6 h-72 rounded-2xl" />
    </div>
  );
}
