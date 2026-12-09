'use client';
import { MOVEMENT_TYPE } from '@rayza/shared';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { DataTable } from '@/components/ui/data-table';
import { Select } from '@/components/ui/form';
import { PageHeader } from '@/components/ui/page-header';
import { FilterChips, SearchInput, Toolbar } from '@/components/ui/toolbar';
import { useList } from '@/hooks/use-list';
import { useWarehouses } from '@/hooks/use-lookups';
import { fmtDateTime, fmtQty, formatMoney, humanize } from '@/lib/format';
import { t } from '@/lib/i18n';

interface Movement {
  id: string;
  type: string;
  quantity: string;
  unitCost: string;
  balanceAfter: string;
  refNumber: string;
  refType: string;
  note: string | null;
  createdAt: string;
  productId: string;
  product: { sku: string; name: string };
  warehouse: { code: string; name: string };
  batch: { code: string } | null;
}

export default function MovementsPage() {
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const whs = useWarehouses();
  const list = useList<Movement>('/stock/movements', { q, type: type || undefined, warehouseId: warehouseId || undefined });

  return (
    <>
      <PageHeader eyebrow={t('Inventory')} title={t('Stock ledger')} description={t(
        'Every unit in and out, append-only. Rows cannot be edited or deleted, even in the database.'
      )} />
      <Toolbar>
        <div className="flex flex-1 flex-col gap-3 sm:flex-row">
          <SearchInput value={q} onChange={setQ} placeholder={t('Search product or reference')} />
          <Select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} className="sm:w-48" aria-label={t('Warehouse')}>
            <option value="">{t('All warehouses')}</option>
            {whs.data?.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </Select>
        </div>
      </Toolbar>
      <div className="mb-4"><FilterChips value={type} onChange={setType} options={[...MOVEMENT_TYPE]} /></div>
      <DataTable
        rows={list.data?.pages.flatMap((p) => p.items)}
        loading={list.isLoading}
        rowKey={(r) => r.id}
        href={(r) => `/products/${r.productId}`}
        hasMore={list.hasNextPage}
        loadingMore={list.isFetchingNextPage}
        onLoadMore={() => list.fetchNextPage()}
        columns={[
          { key: 'when', header: t('When'), cell: (r) => <span className="text-zinc-400">{fmtDateTime(r.createdAt)}</span> },
          { key: 'p', header: t('Product'), cell: (r) => <span><span className="block">{r.product.name}</span><span className="block font-mono text-[11px] font-normal text-zinc-500">{r.product.sku}{r.batch ? ` · ${r.batch.code}` : ''}</span></span> },
          { key: 't', header: t('Type'), cell: (r) => <Badge tone={Number(r.quantity) > 0 ? 'success' : 'crimson'}>{humanize(r.type)}</Badge> },
          { key: 'ref', header: t('Reference'), cell: (r) => <span className="font-mono text-xs">{r.refNumber}</span> },
          { key: 'wh', header: t('WH'), cell: (r) => r.warehouse.code },
          { key: 'q', header: t('Qty'), align: 'right', cell: (r) => <span className={Number(r.quantity) > 0 ? 'text-success' : 'text-crimson-300'}>{Number(r.quantity) > 0 ? '+' : ''}{fmtQty(r.quantity)}</span> },
          { key: 'c', header: t('Unit cost'), align: 'right', cell: (r) => <span className="text-zinc-500">{formatMoney(r.unitCost)}</span> },
          { key: 'b', header: t('Balance'), align: 'right', cell: (r) => fmtQty(r.balanceAfter) },
        ]}
        mobile={{ title: (r) => r.product.name, subtitle: (r) => `${humanize(r.type)} · ${r.refNumber} · ${r.warehouse.code}`, trailing: (r) => <span className={Number(r.quantity) > 0 ? 'text-success' : 'text-crimson-300'}>{Number(r.quantity) > 0 ? '+' : ''}{fmtQty(r.quantity)}</span> }}
      />
    </>
  );
}
