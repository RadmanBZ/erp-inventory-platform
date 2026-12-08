'use client';

import { CustomerSchema } from '@rayza/shared';
import { AlertTriangle, Coins, CreditCard, Pencil, Receipt } from 'lucide-react';
import { use, useState } from 'react';
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { ChartTooltip } from '@/components/charts/chart-tooltip';
import { AXIS, SERIES } from '@/components/charts/palette';
import { CrudSheet } from '@/components/forms/crud-sheet';
import { PARTY_FIELDS } from '@/components/forms/party-fields';
import { StatusBadge } from '@/components/ui/badge';
import { Card, CardHeader } from '@/components/ui/card';
import { DataTable } from '@/components/ui/data-table';
import { DetailHeader, DetailSkeleton, KeyValues, SectionTitle } from '@/components/ui/detail';
import { Empty } from '@/components/ui/empty';
import { StatCard, StatGrid } from '@/components/ui/stat';
import { useGet } from '@/hooks/use-list';
import { usePriceLists } from '@/hooks/use-lookups';
import { fmtDate, formatMoney } from '@/lib/format';
import type { Party } from '@/lib/types';
import { useSession } from '@/providers/session';

interface CustomerDetail extends Party {
  salesOrders: { id: string; number: string; status: string; total: string; orderDate: string }[];
  invoices: { id: string; number: string; status: string; total: string; issueDate: string; dueDate: string }[];
  revenue: { month: string; revenue: string }[];
}

export default function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useSession();
  const [edit, setEdit] = useState(false);
  const priceLists = usePriceLists();
  const { data: c, isLoading } = useGet<CustomerDetail>(`/customers/${id}`);
  if (isLoading || !c) return <DetailSkeleton />;
  const ytd = c.revenue.reduce((s, r) => s + Number(r.revenue), 0);
  const limit = Number(c.creditLimit ?? 0);

  return (
    <>
      <DetailHeader
        back={{ href: '/customers', label: 'Customers' }}
        eyebrow={c.code}
        title={c.name}
        meta={<>{c.email && <span>{c.email}</span>}{c.phone && <span>{c.phone}</span>}{c.vatNumber && <span className="font-mono">VATIN {c.vatNumber}</span>}</>}
        actions={can('sales.write') && <button className="btn-ghost" onClick={() => setEdit(true)}><Pencil className="size-4" /> Edit</button>}
      />
      <StatGrid>
        <StatCard i={0} hero icon={Coins} label="Revenue (12 mo)" value={formatMoney(ytd)} />
        <StatCard i={1} icon={Receipt} label="Open balance" value={formatMoney(c.balance ?? 0)} />
        <StatCard i={2} icon={AlertTriangle} label="Overdue" value={formatMoney(c.overdue ?? 0)} tone={Number(c.overdue) > 0 ? 'danger' : 'neutral'} hint={Number(c.overdue) > 0 ? 'Follow up on collection' : 'Nothing overdue'} />
        <StatCard i={3} icon={CreditCard} label="Credit limit" value={limit ? formatMoney(limit) : 'None'} hint={limit ? `${Math.round((Number(c.balance) / limit) * 100)}% used` : `Net ${c.paymentTermsDays} terms`} />
      </StatGrid>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Monthly revenue" subtitle="Invoiced, excluding VAT" />
          {c.revenue.length ? (
            <div className="h-60 px-2 pt-4 pb-2">
              <ResponsiveContainer>
                <AreaChart data={c.revenue.map((r) => ({ month: r.month, revenue: Number(r.revenue) }))}>
                  <defs>
                    <linearGradient id="cust-rev" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0" stopColor={SERIES[0]} stopOpacity={0.4} />
                      <stop offset="1" stopColor={SERIES[0]} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="month" tick={AXIS.tick} axisLine={false} tickLine={false} />
                  <Tooltip content={(p) => <ChartTooltip {...p} format={(v) => formatMoney(v)} />} />
                  <Area dataKey="revenue" name="Revenue" stroke={SERIES[0]} strokeWidth={2} fill="url(#cust-rev)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : <Empty title="No invoices yet" />}
        </Card>
        <Card className="p-5">
          <h3 className="text-sm font-semibold text-zinc-100">Account</h3>
          <KeyValues className="mt-2" items={[['Price list', c.priceList?.name ?? 'Default'], ['Payment terms', `Net ${c.paymentTermsDays} days`], ['Address', c.address], ['Status', c.isActive ? 'Active' : 'Inactive']]} />
        </Card>
      </div>
      <div className="grid gap-x-4 lg:grid-cols-2">
        <div>
          <SectionTitle>Recent invoices</SectionTitle>
          <DataTable
            rows={c.invoices}
            rowKey={(r) => r.id}
            href={(r) => `/invoices/${r.id}`}
            columns={[
              { key: 'n', header: 'Invoice', cell: (r) => <span className="font-mono text-xs">{r.number}</span> },
              { key: 'd', header: 'Due', cell: (r) => fmtDate(r.dueDate) },
              { key: 's', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
              { key: 't', header: 'Total', align: 'right', cell: (r) => formatMoney(r.total) },
            ]}
            mobile={{ title: (r) => r.number, subtitle: (r) => `Due ${fmtDate(r.dueDate)}`, trailing: (r) => formatMoney(r.total), badge: (r) => <StatusBadge status={r.status} /> }}
          />
        </div>
        <div>
          <SectionTitle>Recent orders</SectionTitle>
          <DataTable
            rows={c.salesOrders}
            rowKey={(r) => r.id}
            href={(r) => `/sales-orders/${r.id}`}
            columns={[
              { key: 'n', header: 'Order', cell: (r) => <span className="font-mono text-xs">{r.number}</span> },
              { key: 'd', header: 'Date', cell: (r) => fmtDate(r.orderDate) },
              { key: 's', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
              { key: 't', header: 'Total', align: 'right', cell: (r) => formatMoney(r.total) },
            ]}
            mobile={{ title: (r) => r.number, subtitle: (r) => fmtDate(r.orderDate), trailing: (r) => formatMoney(r.total), badge: (r) => <StatusBadge status={r.status} /> }}
          />
        </div>
      </div>
      <CrudSheet
        open={edit}
        onOpenChange={setEdit}
        title={`Edit ${c.name}`}
        entity="Customer"
        schema={CustomerSchema}
        path="/customers"
        id={c.id}
        invalidate={['/customers']}
        defaults={{ code: '', name: '', email: '', phone: '', vatNumber: '', address: '', paymentTermsDays: 30, creditLimit: '0', priceListId: null as string | null, isActive: true }}
        initial={{ code: c.code, name: c.name, email: c.email ?? '', phone: c.phone ?? '', vatNumber: c.vatNumber ?? '', address: c.address ?? '', paymentTermsDays: c.paymentTermsDays, creditLimit: String(Number(c.creditLimit ?? 0)), priceListId: c.priceListId ?? null, isActive: c.isActive }}
        fields={[
          ...PARTY_FIELDS,
          { name: 'creditLimit', label: 'Credit limit (OMR, 0 = none)', type: 'number' },
          { name: 'priceListId', label: 'Price list', type: 'select', nullable: true, options: [{ value: '', label: 'Default prices' }, ...(priceLists.data ?? []).map((p) => ({ value: p.id, label: p.name }))] },
          { name: 'isActive', label: 'Active', type: 'switch' },
        ]}
      />
    </>
  );
}
