'use client';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AlertTriangle, Boxes, Coins, Layers } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { DataTable } from '@/components/ui/data-table';
import { Select } from '@/components/ui/form';
import { PageHeader } from '@/components/ui/page-header';
import { Segmented } from '@/components/ui/segmented';
import { Progress, StatCard, StatGrid } from '@/components/ui/stat';
import { SearchInput, Toolbar } from '@/components/ui/toolbar';
import { useDebounced } from '@/hooks/use-list';
import { useWarehouses } from '@/hooks/use-lookups';
import { api } from '@/lib/api';
import { fmtQty, formatCompact, formatMoney } from '@/lib/format';
import { t, tr } from '@/lib/i18n';

interface StockRow {
  productId: string;
  sku: string;
  name: string;
  category: string | null;
  unit: string;
  warehouseId: string;
  warehouseCode: string;
  warehouse: string;
  onHand: string;
  reserved: string;
  available: string;
  avgCost: string;
  value: string;
  reorderPoint: string;
  low: boolean;
}

export default function StockPage() {
  return (
    <Suspense>
      <Stock />
    </Suspense>
  );
}

function Stock() {
  const params = useSearchParams();
  const [q, setQ] = useState('');
  const [warehouseId, setWarehouseId] = useState(params.get('warehouseId') ?? '');
  const [filter, setFilter] = useState<'all' | 'low'>(params.get('filter') === 'low' ? 'low' : 'all');
  const [page, setPage] = useState(0);
  const dq = useDebounced(q);
  const whs = useWarehouses();
  const { data, isLoading } = useQuery({
    queryKey: ['/stock', dq, warehouseId, filter, page],
    queryFn: () => api<{ items: StockRow[]; total: number; summary: { value: string; lowCount: number; units: string } }>('/stock', { query: { q: dq, warehouseId: warehouseId || undefined, low: filter === 'low' ? '1' : undefined, limit: 50, offset: page * 50 } }),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader eyebrow={t('Inventory')} title={t('Stock levels')} description={t(
        'On hand, reserved for confirmed orders and available to sell, per warehouse.'
      )} />
      <StatGrid>
        <StatCard i={0} hero icon={Coins} label={t('Stock value')} value={data ? `OMR ${formatCompact(data.summary.value)}` : '—'} hint={t('Moving average cost')} />
        <StatCard i={1} icon={Boxes} label={t('Units on hand')} value={data ? fmtQty(Math.round(Number(data.summary.units))) : '—'} />
        <StatCard i={2} icon={Layers} label={t('Stock lines')} value={data?.total ?? '—'} hint={t('Product × warehouse')} />
        <StatCard i={3} icon={AlertTriangle} label={t('Below reorder point')} value={data?.summary.lowCount ?? '—'} tone={data?.summary.lowCount ? 'warning' : 'neutral'} hint={t('Available under minimum')} />
      </StatGrid>
      <Toolbar>
        <div className="flex flex-1 flex-col gap-3 sm:flex-row">
          <SearchInput value={q} onChange={(v) => { setQ(v); setPage(0); }} placeholder={t('Search product or SKU')} />
          <Select value={warehouseId} onChange={(e) => { setWarehouseId(e.target.value); setPage(0); }} className="sm:w-52" aria-label={t('Warehouse')}>
            <option value="">{t('All warehouses')}</option>
            {whs.data?.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </Select>
        </div>
        <Segmented value={filter} onChange={(v) => { setFilter(v); setPage(0); }} options={[{ value: 'all', label: t('All stock') }, { value: 'low', label: t('Low stock') }]} />
      </Toolbar>
      <DataTable
        rows={data?.items}
        loading={isLoading}
        rowKey={(r) => `${r.productId}-${r.warehouseId}`}
        href={(r) => `/products/${r.productId}`}
        empty={{ title: filter === 'low' ? t('Nothing is running low') : t('No stock found') }}
        columns={[
          { key: 'name', header: t('Product'), sort: (r) => r.name, cell: (r) => <span><span className="block text-zinc-100">{r.name}</span><span className="block font-mono text-[11px] font-normal text-zinc-500">{r.sku}</span></span> },
          { key: 'wh', header: t('Warehouse'), cell: (r) => <Badge className="font-mono">{r.warehouseCode}</Badge> },
          { key: 'on', header: t('On hand'), align: 'right', sort: (r) => Number(r.onHand), cell: (r) => fmtQty(r.onHand) },
          { key: 'res', header: t('Reserved'), align: 'right', cell: (r) => <span className="text-zinc-500">{fmtQty(r.reserved)}</span> },
          {
            key: 'av',
            header: t('Available'),
            align: 'right',
            sort: (r) => Number(r.available),
            cell: (r) => (
              <div className="ms-auto flex w-40 items-center gap-2">
                <Progress value={Number(r.reorderPoint) ? Number(r.available) / (Number(r.reorderPoint) * 3) : 1} className={r.low ? '[&>div]:!bg-warning' : ''} />
                <span className={r.low ? 'text-warning' : 'text-zinc-100'}>{fmtQty(r.available)}</span>
              </div>
            ),
          },
          { key: 'cost', header: t('Avg cost'), align: 'right', cell: (r) => formatMoney(r.avgCost) },
          { key: 'val', header: t('Value'), align: 'right', sort: (r) => Number(r.value), cell: (r) => formatMoney(r.value) },
        ]}
        mobile={{ title: (r) => r.name, subtitle: (r) => t('{warehouse} · {fmtQty} reserved', {
          warehouse: r.warehouse,
          fmtQty: fmtQty(r.reserved)
        }), trailing: (r) => <span className={r.low ? 'text-warning' : ''}>{fmtQty(r.available)} {tr(r.unit)}</span>, badge: (r) => (r.low ? <Badge tone="warning">{t('Low')}</Badge> : null) }}
      />
      {data && data.total > 50 && (
        <div className="mt-4 flex items-center justify-center gap-3 text-sm text-zinc-500">
          <button className="btn-ghost h-8" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>{t('Previous')}</button>{t('Page {v} of {ceil}', {
            v: page + 1,
            ceil: Math.ceil(data.total / 50)
          })}
          <button className="btn-ghost h-8" disabled={(page + 1) * 50 >= data.total} onClick={() => setPage((p) => p + 1)}>{t('Next')}</button>
        </div>
      )}
    </>
  );
}
