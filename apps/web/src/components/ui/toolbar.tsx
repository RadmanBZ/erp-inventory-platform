'use client';
import { Search, X } from 'lucide-react';
import { motion } from 'motion/react';
import { useId } from 'react';
import { cn } from '@/lib/cn';
import { humanize } from '@/lib/format';
import { t } from '@/lib/i18n';

export function SearchInput({
  value,
  onChange,
  placeholder,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={cn('relative w-full sm:w-72', className)}>
      <Search className="pointer-events-none absolute top-1/2 start-3 size-4 -translate-y-1/2 text-zinc-600" />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder ?? t('Search…')}
        aria-label={placeholder ?? t('Search…')}
        className="field ps-9"
      />
      {value && (
        <button onClick={() => onChange('')} className="absolute top-1/2 end-2.5 -translate-y-1/2 text-zinc-500 hover:text-white" aria-label={t('Clear search')}>
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

/** Horizontal, scrollable filter chips with an animated active pill. */
export function FilterChips({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: string[];
}) {
  const id = useId();
  return (
    <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0" role="tablist">
      {['', ...options].map((o) => (
        <button
          key={o || 'all'}
          role="tab"
          aria-selected={value === o}
          onClick={() => onChange(o)}
          className={cn(
            'relative h-8 shrink-0 rounded-full px-3.5 text-xs font-medium transition-colors',
            value === o ? 'text-white' : 'text-zinc-500 ring-1 ring-white/[0.06] hover:text-zinc-200',
          )}
        >
          {value === o && (
            <motion.span
              layoutId={`chip-${id}`}
              className="absolute inset-0 rounded-full bg-gradient-to-r from-crimson-600/60 to-crimson-800/50 ring-1 ring-crimson-400/40"
              transition={{ type: 'spring', stiffness: 500, damping: 38 }}
            />
          )}
          <span className="relative">{o ? humanize(o) : t('All')}</span>
        </button>
      ))}
    </div>
  );
}

export function Toolbar({ children }: { children: React.ReactNode }) {
  return <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">{children}</div>;
}
