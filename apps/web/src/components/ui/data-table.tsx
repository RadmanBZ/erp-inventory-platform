'use client';
import { ArrowDown, ArrowUp, ChevronRight } from 'lucide-react';
import { motion } from 'motion/react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { cn } from '@/lib/cn';
import { Spinner } from './splash';
import { Empty } from './empty';
import { t, tr } from '@/lib/i18n';

export interface Column<T> {
  key: string;
  header: string;
  cell: (row: T) => React.ReactNode;
  align?: 'left' | 'right' | 'center';
  className?: string;
  /** Sort value; enables click-to-sort on the client for the loaded rows. */
  sort?: (row: T) => string | number;
  /** Hidden in the mobile card layout. */
  hideOnMobile?: boolean;
}

export interface MobileSpec<T> {
  title: (r: T) => React.ReactNode;
  subtitle?: (r: T) => React.ReactNode;
  trailing?: (r: T) => React.ReactNode;
  badge?: (r: T) => React.ReactNode;
}

interface Props<T> {
  rows: T[] | undefined;
  columns: Column<T>[];
  rowKey: (row: T) => string;
  loading?: boolean;
  href?: (row: T) => string | undefined;
  onRowClick?: (row: T) => void;
  /** Card layout for phones: title, subtitle and a trailing value. */
  mobile: MobileSpec<T>;
  empty?: { title: string; hint?: string; action?: React.ReactNode };
  footer?: React.ReactNode;
  hasMore?: boolean;
  loadingMore?: boolean;
  onLoadMore?: () => void;
}

export function DataTable<T>({ rows, columns, rowKey, loading, href, onRowClick, mobile, empty, footer, hasMore, loadingMore, onLoadMore }: Props<T>) {
  const router = useRouter();
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const sorted = useMemo(() => {
    if (!rows || !sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col?.sort) return rows;
    return [...rows].sort((a, b) => {
      const va = col.sort!(a);
      const vb = col.sort!(b);
      return (va > vb ? 1 : va < vb ? -1 : 0) * sort.dir;
    });
  }, [rows, sort, columns]);

  if (loading && !rows) return <TableSkeleton cols={columns.length} />;
  if (!sorted?.length) return <div className="surface"><Empty title={empty?.title ?? t('Nothing here yet')} hint={tr(empty?.hint)} action={empty?.action} /></div>;

  const Row = ({ r, children, className }: { r: T; children: React.ReactNode; className: string }) => {
    const to = href?.(r);
    if (to) return <Link href={to} className={className}>{children}</Link>;
    if (onRowClick) return <button type="button" onClick={() => onRowClick(r)} className={cn(className, 'w-full text-start')}>{children}</button>;
    return <div className={className}>{children}</div>;
  };

  return (
    <>
      {/* desktop */}
      <div className="surface hidden overflow-hidden md:block">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/[0.06] text-start">
                {columns.map((c) => (
                  <th
                    key={c.key}
                    scope="col"
                    className={cn(
                      'h-11 px-4 text-[11px] font-semibold tracking-wider whitespace-nowrap text-zinc-500 uppercase first:ps-5 last:pe-5',
                      c.align === 'right' && 'text-end',
                      c.align === 'center' && 'text-center',
                    )}
                  >
                    {c.sort ? (
                      <button
                        className="inline-flex items-center gap-1 uppercase hover:text-zinc-300"
                        onClick={() => setSort((s) => (s?.key === c.key ? { key: c.key, dir: s.dir === 1 ? -1 : 1 } : { key: c.key, dir: -1 }))}
                      >
                        {tr(c.header)}
                        {sort?.key === c.key && (sort.dir === 1 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sorted.map((r, i) => {
                const to = href?.(r);
                return (
                  <motion.tr
                    key={rowKey(r)}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: Math.min(i, 15) * 0.015 }}
                    onClick={to ? () => router.push(to) : onRowClick ? () => onRowClick(r) : undefined}
                    className={cn(
                      'group border-b border-white/[0.035] transition-colors last:border-0',
                      (to || onRowClick) && 'cursor-pointer hover:bg-gradient-to-r hover:from-crimson-600/[0.07] hover:to-transparent',
                    )}
                  >
                    {columns.map((c, ci) => (
                      <td
                        key={c.key}
                        className={cn(
                          'h-12 px-4 whitespace-nowrap text-zinc-300 first:ps-5 last:pe-5',
                          c.align === 'right' && 'text-end tabular-nums',
                          c.align === 'center' && 'text-center',
                          c.className,
                        )}
                      >
                        {to && ci === 0 ? (
                          <Link href={to} className="font-medium text-zinc-100 group-hover:text-white">
                            {c.cell(r)}
                          </Link>
                        ) : (
                          c.cell(r)
                        )}
                      </td>
                    ))}
                  </motion.tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {footer}
      </div>

      {/* mobile */}
      <ul className="space-y-2 md:hidden">
        {sorted.map((r, i) => (
          <motion.li
            key={rowKey(r)}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: Math.min(i, 12) * 0.025, duration: 0.35 }}
          >
            <Row r={r} className="surface flex items-center gap-3 p-4 active:scale-[0.99]">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-medium text-zinc-100">{mobile.title(r)}</p>
                  {mobile.badge?.(r)}
                </div>
                {mobile.subtitle && <p className="mt-0.5 truncate text-xs text-zinc-500">{mobile.subtitle(r)}</p>}
              </div>
              {mobile.trailing && <div className="shrink-0 text-end text-sm text-zinc-200 tabular-nums">{mobile.trailing(r)}</div>}
              {(href || onRowClick) && <ChevronRight className='size-4 shrink-0 text-zinc-600 rtl:-scale-x-100' />}
            </Row>
          </motion.li>
        ))}
      </ul>

      {hasMore && (
        <div className="mt-4 flex justify-center">
          <button className="btn-ghost" onClick={onLoadMore} disabled={loadingMore}>
            {loadingMore ? <Spinner /> : t('Load more')}
          </button>
        </div>
      )}
    </>
  );
}

export function TableSkeleton({ cols = 5, rows = 8 }: { cols?: number; rows?: number }) {
  return (
    <div className="surface overflow-hidden p-2" aria-busy="true" aria-label={t('Loading')}>
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className="flex items-center gap-4 px-3 py-3.5" style={{ opacity: 1 - r * 0.09 }}>
          {Array.from({ length: Math.min(cols, 6) }).map((__, c) => (
            <div key={c} className="skeleton h-3.5" style={{ width: c === 0 ? '22%' : `${10 + ((r + c) % 4) * 4}%` }} />
          ))}
        </div>
      ))}
    </div>
  );
}
