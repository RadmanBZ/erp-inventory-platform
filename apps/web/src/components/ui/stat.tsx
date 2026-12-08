'use client';

import type { LucideIcon } from 'lucide-react';
import { motion } from 'motion/react';
import { cn } from '@/lib/cn';
import { Card } from './card';

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'neutral',
  hero,
  i = 0,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: LucideIcon;
  tone?: 'neutral' | 'warning' | 'danger' | 'success';
  hero?: boolean;
  i?: number;
}) {
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}>
      <Card hero={hero} className="h-full p-4 sm:p-5">
        <div className="flex items-center gap-2 text-xs font-medium text-zinc-400">
          {Icon && (
            <span className="grid size-7 place-items-center rounded-lg bg-white/[0.05] ring-1 ring-white/[0.08]">
              <Icon className="size-3.5 text-crimson-300" />
            </span>
          )}
          {label}
        </div>
        <p className="mt-3 text-xl font-semibold tracking-tight text-white tabular-nums sm:text-2xl">{value}</p>
        {hint && (
          <p
            className={cn(
              'mt-1 text-xs',
              tone === 'warning' ? 'text-warning' : tone === 'danger' ? 'text-danger' : tone === 'success' ? 'text-success' : 'text-zinc-500',
            )}
          >
            {hint}
          </p>
        )}
      </Card>
    </motion.div>
  );
}

export function StatGrid({ children }: { children: React.ReactNode }) {
  return <div className="mb-5 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">{children}</div>;
}

export function Progress({ value, className }: { value: number; className?: string }) {
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className={cn('h-1.5 w-full overflow-hidden rounded-full bg-white/[0.05]', className)}>
      <motion.div
        className={cn('h-full rounded-full', v >= 1 ? 'bg-success' : 'bg-gradient-to-r from-crimson-600 to-crimson-300')}
        initial={{ width: 0 }}
        animate={{ width: `${v * 100}%` }}
        transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
      />
    </div>
  );
}
