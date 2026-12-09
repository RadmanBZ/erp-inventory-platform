'use client';

import { useState } from 'react';
import { DataTable, type Column, type MobileSpec } from '@/components/ui/data-table';
import { PageHeader } from '@/components/ui/page-header';
import { FilterChips, SearchInput, Toolbar } from '@/components/ui/toolbar';
import { useList } from '@/hooks/use-list';
import { t } from '@/lib/i18n';

/**
 * The shape every document register shares: header, search, status chips and an
 * infinitely scrolling table that collapses into cards on phones.
 */
export function DocList<T>({
  eyebrow,
  title,
  description,
  path,
  statuses,
  params,
  actions,
  columns,
  mobile,
  href,
  rowKey,
  searchPlaceholder,
  empty,
  filters,
  children,
  onRowClick,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  path: string;
  statuses?: readonly string[];
  params?: Record<string, string | undefined>;
  actions?: React.ReactNode;
  columns: Column<T>[];
  mobile: MobileSpec<T>;
  href?: (r: T) => string | undefined;
  rowKey?: (r: T) => string;
  searchPlaceholder?: string;
  empty?: { title: string; hint?: string; action?: React.ReactNode };
  filters?: React.ReactNode;
  children?: React.ReactNode;
  onRowClick?: (r: T) => void;
}) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const list = useList<T>(path, { q, status: status || undefined, ...params });
  return (
    <>
      <PageHeader eyebrow={eyebrow} title={title} description={description} actions={actions} />
      {children}
      <Toolbar>
        <div className="flex flex-1 flex-col gap-3 sm:flex-row">
          <SearchInput value={q} onChange={setQ} placeholder={searchPlaceholder ?? t('Search number or party')} />
          {filters}
        </div>
      </Toolbar>
      {statuses && (
        <div className="mb-4">
          <FilterChips value={status} onChange={setStatus} options={[...statuses]} />
        </div>
      )}
      <DataTable
        rows={list.data?.pages.flatMap((p) => p.items)}
        loading={list.isLoading}
        rowKey={rowKey ?? ((r) => (r as { id: string }).id)}
        href={href}
        onRowClick={onRowClick}
        hasMore={list.hasNextPage}
        loadingMore={list.isFetchingNextPage}
        onLoadMore={() => list.fetchNextPage()}
        columns={columns}
        mobile={mobile}
        empty={empty}
      />
    </>
  );
}
