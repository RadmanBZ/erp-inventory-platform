import { formatCompact, formatMoney } from '@rayza/shared';
import { dateLocale, ltr, t, tr } from './i18n';

export { formatCompact, formatMoney };

export const fmtDate = (d: string | Date | null | undefined) =>
  d
    ? new Date(d).toLocaleDateString(dateLocale(), { day: '2-digit', month: 'short', year: 'numeric' })
    : '—';

export const fmtDateTime = (d: string | Date | null | undefined) =>
  d
    ? new Date(d).toLocaleString(dateLocale(), {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—';

export const fmtQty = (v: string | number | null | undefined) =>
  Number(v ?? 0).toLocaleString('en-US', { maximumFractionDigits: 3 });

export const fmtPct = (v: number, digits = 1) => ltr(`${(v * 100).toFixed(digits)}%`);

export function timeAgo(d: string | Date) {
  const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return t('just now');
  const m = Math.round(s / 60);
  if (m < 60) return t('{n}m ago', { n: m });
  const h = Math.round(m / 60);
  if (h < 24) return t('{n}h ago', { n: h });
  return t('{n}d ago', { n: Math.round(h / 24) });
}

/** SNAKE_CASE enum -> "Sentence case" label, translated for the active locale. */
export const humanize = (s: string) =>
  tr(
    s
      .toLowerCase()
      .split('_')
      .map((w, i) => (i === 0 ? w[0]?.toUpperCase() + w.slice(1) : w))
      .join(' '),
  );
