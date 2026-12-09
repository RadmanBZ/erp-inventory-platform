'use client';
import { Github, Info } from 'lucide-react';
import { IS_DEMO } from '@/lib/demo';
import { t } from '@/lib/i18n';

/** Shown only in the static GitHub Pages build: says plainly that data is a recorded, read-only snapshot. */
export function DemoBanner() {
  if (!IS_DEMO) return null;
  return (
    <div className="relative z-30 flex items-center justify-center gap-2 border-b border-white/5 bg-crimson-600/15 px-4 py-1.5 text-center text-xs text-zinc-300">
      <Info className="size-3.5 shrink-0 text-crimson-400" />
      <span>
        <b className="font-semibold text-white">{t('Live demo')}</b> {t('· read-only snapshot of the real API')}<span className="hidden md:inline"> {t('· 400 days of seeded trading, assistant answers are recorded')}</span>
      </span>
      <a href="https://github.com/RadmanBZ/erp-inventory-platform" target="_blank" rel="noreferrer" className="ms-1 hidden items-center gap-1 font-semibold text-white hover:underline sm:inline-flex">
        <Github className="size-3.5" /> {t('Source')}</a>
    </div>
  );
}
