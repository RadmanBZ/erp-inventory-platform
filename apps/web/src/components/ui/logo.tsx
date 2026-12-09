'use client';

import { useId } from 'react';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';

/** Rayza mark: three ledger bars rising inside a rounded crimson tile. */
export function LogoMark({ className }: { className?: string }) {
  // Unique gradient ids: the mark renders in both the (hidden) sidebar and the mobile header.
  const uid = useId().replace(/:/g, '');
  const tile = `lg-tile-${uid}`;
  const bar = `lg-bar-${uid}`;
  return (
    <svg viewBox="0 0 40 40" className={cn('size-8', className)} aria-hidden>
      <defs>
        <linearGradient id={tile} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#c93a55" />
          <stop offset="0.55" stopColor="#7a1629" />
          <stop offset="1" stopColor="#2a070d" />
        </linearGradient>
        <linearGradient id={bar} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" />
          <stop offset="1" stopColor="#f0a1ae" stopOpacity="0.7" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11" fill={`url(#${tile})`} />
      <rect x="0.5" y="0.5" width="39" height="39" rx="10.5" fill="none" stroke="#fff" strokeOpacity=".14" />
      <rect x="10" y="20" width="4.5" height="10" rx="2.25" fill={`url(#${bar})`} opacity=".55" />
      <rect x="17.75" y="14" width="4.5" height="16" rx="2.25" fill={`url(#${bar})`} opacity=".8" />
      <rect x="25.5" y="9" width="4.5" height="21" rx="2.25" fill={`url(#${bar})`} />
    </svg>
  );
}

export function Logo({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <span dir="ltr" className={cn('flex items-center gap-2.5', className)}>
      <LogoMark />
      {!compact && (
        <span className="text-[16px] font-bold tracking-[0.14em] text-white">{t('RAYZA')}<span className="text-crimson-400">.</span>
        </span>
      )}
    </span>
  );
}
