'use client';

import { SupplierSchema } from '@ledgr/shared';
import { Building2, Plus } from 'lucide-react';
import { useState } from 'react';
import { CrudSheet } from '@/components/forms/crud-sheet';
import { PARTY_FIELDS } from '@/components/forms/party-fields';
import { Badge } from '@/components/ui/badge';
import { DataTable } from '@/components/ui/data-table';
import { PageHeader } from '@/components/ui/page-header';
import { SearchInput, Toolbar } from '@/components/ui/toolbar';
import { useList } from '@/hooks/use-list';
import { formatMoney } from '@/lib/format';
import type { Party } from '@/lib/types';
import { useSession } from '@/providers/session';


export default function SuppliersPage() {
  const { can } = useSession();
  const [q, setQ] = useState('');
  const [edit, setEdit] = useState<(Party & { _count?: { purchaseOrders: number } }) | null | undefined>(undefined);
  const list = useList<Party & { _count: { purchaseOrders: number } }>('/suppliers', { q });

  return (
    <>
      <PageHeader
        eyebrow="Purchasing"
        title="Suppliers"
        description="Who you buy from, their terms and what you owe them."
        actions={can('purchasing.write') && <button className="btn-primary" onClick={() => setEdit(null)}><Plus className="size-4" /> New supplier</button>}
      />
      <Toolbar><SearchInput value={q} onChange={setQ} placeholder="Search suppliers" /></Toolbar>
      <DataTable
        rows={list.data?.pages.flatMap((p) => p.items)}
        loading={list.isLoading}
        rowKey={(r) => r.id}
        onRowClick={can('purchasing.write') ? (r) => setEdit(r) : undefined}
        hasMore={list.hasNextPage}
        onLoadMore={() => list.fetchNextPage()}
        columns={[
          { key: 'name', header: 'Supplier', sort: (r) => r.name, cell: (r) => <span className="flex items-center gap-3"><Building2 className="size-4 text-crimson-300" /><span><span className="block text-zinc-100">{r.name}</span><span className="block font-mono text-[11px] text-zinc-500">{r.code}</span></span></span> },
          { key: 'contact', header: 'Contact', cell: (r) => <span className="text-zinc-400">{r.email ?? r.phone ?? '—'}</span> },
          { key: 'vat', header: 'VATIN', cell: (r) => <span className="font-mono text-xs">{r.vatNumber ?? '—'}</span> },
          { key: 'terms', header: 'Terms', cell: (r) => <Badge>Net {r.paymentTermsDays}</Badge> },
          { key: 'pos', header: 'Orders', align: 'right', cell: (r) => r._count.purchaseOrders },
          { key: 'bal', header: 'We owe', align: 'right', sort: (r) => Number(r.balance), cell: (r) => <span className={Number(r.balance) > 0 ? 'text-warning' : 'text-zinc-500'}>{formatMoney(r.balance ?? 0)}</span> },
        ]}
        mobile={{ title: (r) => r.name, subtitle: (r) => `${r.code} · Net ${r.paymentTermsDays}`, trailing: (r) => formatMoney(r.balance ?? 0) }}
      />
      <CrudSheet
        open={edit !== undefined}
        onOpenChange={(o) => !o && setEdit(undefined)}
        title={edit ? `Edit ${edit.name}` : 'New supplier'}
        entity="Supplier"
        schema={SupplierSchema}
        path="/suppliers"
        id={edit?.id}
        invalidate={['/suppliers']}
        defaults={{ code: '', name: '', email: '', phone: '', vatNumber: '', address: '', paymentTermsDays: 30, isActive: true }}
        initial={edit ? { ...edit, email: edit.email ?? '', phone: edit.phone ?? '', vatNumber: edit.vatNumber ?? '', address: edit.address ?? '' } : null}
        fields={[...PARTY_FIELDS, { name: 'isActive', label: 'Active', type: 'switch' }]}
      />
    </>
  );
}
