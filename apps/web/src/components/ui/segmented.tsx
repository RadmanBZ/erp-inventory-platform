'use client';
import { motion } from 'motion/react';
import { useId } from 'react';
import { cn } from '@/lib/cn';
import { tr } from '@/lib/i18n';

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  className?: string;
}) {
  const id = useId();
  return (
    <div
      role="tablist"
      className={cn('inline-flex rounded-xl bg-white/[0.03] p-1 ring-1 ring-white/[0.06] ring-inset', className)}
    >
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'relative h-7 rounded-lg px-3 text-xs font-medium transition-colors',
            value === o.value ? 'text-white' : 'text-zinc-500 hover:text-zinc-300',
          )}
        >
          {value === o.value && (
            <motion.span
              layoutId={`seg-${id}`}
              className="absolute inset-0 rounded-lg bg-gradient-to-b from-crimson-500/40 to-crimson-700/30 ring-1 ring-crimson-400/30"
              transition={{ type: 'spring', stiffness: 500, damping: 36 }}
            />
          )}
          <span className="relative">{tr(o.label)}</span>
        </button>
      ))}
    </div>
  );
}
