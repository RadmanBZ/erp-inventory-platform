'use client';
import { CustomerSchema } from '@rayza/shared';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { CrudSheet } from '@/components/forms/crud-sheet';
import { PARTY_FIELDS } from '@/components/forms/party-fields';
import { Badge } from '@/components/ui/badge';
import { DataTable } from '@/components/ui/data-table';
import { PageHeader } from '@/components/ui/page-header';
import { SearchInput, Toolbar } from '@/components/ui/toolbar';
import { useList } from '@/hooks/use-list';
import { usePriceLists } from '@/hooks/use-lookups';
import { formatMoney } from '@/lib/format';
import type { Party } from '@/lib/types';
import { Avatar } from '@/components/layout/sidebar';
import { useSession } from '@/providers/session';
import { t } from '@/lib/i18n';

export default function CustomersPage() {
  const { can } = useSession();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const priceLists = usePriceLists();
  const list = useList<Party>('/customers', { q });

  return (
    <>
      <PageHeader
        eyebrow={t('Sales')}
        title={t('Customers')}
        description={t('Accounts, credit limits, price lists and what each customer owes.')}
        actions={can('sales.write') && <button className="btn-primary" onClick={() => setOpen(true)}><Plus className="size-4" /> {t('New customer')}</button>}
      />
      <Toolbar><SearchInput value={q} onChange={setQ} placeholder={t('Search name, code or email')} /></Toolbar>
      <DataTable
        rows={list.data?.pages.flatMap((p) => p.items)}
        loading={list.isLoading}
        rowKey={(r) => r.id}
        href={(r) => `/customers/${r.id}`}
        hasMore={list.hasNextPage}
        onLoadMore={() => list.fetchNextPage()}
        columns={[
          { key: 'name', header: t('Customer'), sort: (r) => r.name, cell: (r) => <span className="flex items-center gap-3"><Avatar name={r.name} className="size-8 rounded-lg text-[10px]" /><span><span className="block">{r.name}</span><span className="block font-mono text-[11px] font-normal text-zinc-500">{r.code}</span></span></span> },
          { key: 'pl', header: t('Price list'), cell: (r) => <Badge tone={r.priceList?.name.startsWith('Key') ? 'crimson' : 'neutral'}>{r.priceList?.name ?? t('Default')}</Badge> },
          { key: 'terms', header: t('Terms'), cell: (r) => `Net ${r.paymentTermsDays}` },
          { key: 'bal', header: t('Balance'), align: 'right', sort: (r) => Number(r.balance), cell: (r) => formatMoney(r.balance ?? 0) },
          { key: 'od', header: t('Overdue'), align: 'right', sort: (r) => Number(r.overdue), cell: (r) => (Number(r.overdue) > 0 ? <Badge tone="danger">{formatMoney(r.overdue!)}</Badge> : <span className="text-zinc-600">—</span>) },
        ]}
        mobile={{ title: (r) => r.name, subtitle: (r) => t('{code} · Net {paymentTermsDays}', {
          code: r.code,
          paymentTermsDays: r.paymentTermsDays
        }), trailing: (r) => formatMoney(r.balance ?? 0), badge: (r) => (Number(r.overdue) > 0 ? <Badge tone="danger">{t('Overdue')}</Badge> : null) }}
      />
      <CrudSheet
        open={open}
        onOpenChange={setOpen}
        title={t('New customer')}
        entity="Customer"
        schema={CustomerSchema}
        path="/customers"
        invalidate={['/customers']}
        defaults={{ code: '', name: '', email: '', phone: '', vatNumber: '', address: '', paymentTermsDays: 30, creditLimit: '0', priceListId: null as string | null, isActive: true }}
        fields={[
          ...PARTY_FIELDS,
          { name: 'creditLimit', label: t('Credit limit (OMR, 0 = none)'), type: 'number' },
          { name: 'priceListId', label: t('Price list'), type: 'select', nullable: true, options: [{ value: '', label: t('Default prices') }, ...(priceLists.data ?? []).map((p) => ({ value: p.id, label: p.name }))] },
        ]}
      />
    </>
  );
}
