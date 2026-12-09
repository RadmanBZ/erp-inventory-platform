'use client';
import { CalendarClock, Layers, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { DataTable } from '@/components/ui/data-table';
import { PageHeader } from '@/components/ui/page-header';
import { StatCard, StatGrid } from '@/components/ui/stat';
import { SearchInput, Toolbar } from '@/components/ui/toolbar';
import { useDebounced, useGet } from '@/hooks/use-list';
import { fmtDate, fmtQty } from '@/lib/format';
import { t } from '@/lib/i18n';

interface BatchRow { id: string; code: string; expiryDate: string | null; productId: string; sku: string; name: string; onHand: string; warehouses: string; daysToExpiry: number | null; status: 'OK' | 'EXPIRING' | 'EXPIRED' | 'NO_EXPIRY' }

export default function BatchesPage() {
  const [q, setQ] = useState('');
  const dq = useDebounced(q);
  const { data, isLoading } = useGet<BatchRow[]>('/stock/batches', { q: dq || undefined });
  const expiring = data?.filter((b) => b.status === 'EXPIRING').length ?? 0;
  const expired = data?.filter((b) => b.status === 'EXPIRED').length ?? 0;
  return (
    <>
      <PageHeader eyebrow={t('Inventory')} title={t('Batches & expiry')} description={t('Lot-tracked stock ordered by expiry, so the oldest goods ship first.')} />
      <StatGrid>
        <StatCard i={0} hero icon={Layers} label={t('Active batches')} value={data?.length ?? '—'} />
        <StatCard i={1} icon={CalendarClock} label={t('Expiring in 30 days')} value={expiring} tone={expiring ? 'warning' : 'neutral'} hint={t('Prioritise for dispatch')} />
        <StatCard i={2} icon={ShieldAlert} label={t('Expired')} value={expired} tone={expired ? 'danger' : 'neutral'} hint={expired ? t('Write off or return') : t('None')} />
        <StatCard i={3} icon={Layers} label={t('Units in batches')} value={fmtQty(Math.round(data?.reduce((s, b) => s + Number(b.onHand), 0) ?? 0))} />
      </StatGrid>
      <Toolbar><SearchInput value={q} onChange={setQ} placeholder={t('Search product or batch code')} /></Toolbar>
      <DataTable
        rows={data}
        loading={isLoading}
        rowKey={(r) => r.id}
        href={(r) => `/products/${r.productId}`}
        columns={[
          { key: 'code', header: t('Batch'), cell: (r) => <span className="font-mono text-xs">{r.code}</span> },
          { key: 'p', header: t('Product'), cell: (r) => <span className="text-zinc-200">{r.name}</span> },
          { key: 'wh', header: t('Warehouses'), cell: (r) => r.warehouses },
          { key: 'exp', header: t('Expiry'), sort: (r) => r.daysToExpiry ?? 9999, cell: (r) => fmtDate(r.expiryDate) },
          { key: 'days', header: t('Status'), cell: (r) => <Badge tone={r.status === 'EXPIRED' ? 'danger' : r.status === 'EXPIRING' ? 'warning' : 'success'} dot>{r.daysToExpiry === null ? t('No expiry') : r.daysToExpiry < 0 ? t('Expired {v}d ago', {
            v: -r.daysToExpiry
          }) : t('{daysToExpiry} days left', {
            daysToExpiry: r.daysToExpiry
          })}</Badge> },
          { key: 'q', header: t('On hand'), align: 'right', cell: (r) => fmtQty(r.onHand) },
        ]}
        mobile={{ title: (r) => r.name, subtitle: (r) => `${r.code} · ${fmtDate(r.expiryDate)}`, trailing: (r) => fmtQty(r.onHand), badge: (r) => (r.status !== 'OK' ? <Badge tone={r.status === 'EXPIRED' ? 'danger' : 'warning'}>{r.daysToExpiry}d</Badge> : null) }}
      />
    </>
  );
}
