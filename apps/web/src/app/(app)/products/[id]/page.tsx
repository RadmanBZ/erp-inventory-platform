'use client';

import { Boxes, Coins, Pencil, Percent, TrendingUp } from 'lucide-react';
import { use, useState } from 'react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { ChartTooltip } from '@/components/charts/chart-tooltip';
import { AXIS, SERIES } from '@/components/charts/palette';
import { ProductSheet } from '@/components/forms/product-sheet';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader } from '@/components/ui/card';
import { DataTable } from '@/components/ui/data-table';
import { DetailHeader, DetailSkeleton, KeyValues, SectionTitle } from '@/components/ui/detail';
import { Empty } from '@/components/ui/empty';
import { Progress, StatCard, StatGrid } from '@/components/ui/stat';
import { useGet } from '@/hooks/use-list';
import { fmtDateTime, fmtQty, formatMoney, humanize } from '@/lib/format';
import type { Product } from '@/lib/types';
import { useSession } from '@/providers/session';

interface ProductDetail extends Product {
  unit: { code: string; name: string };
  category: { id: string; name: string } | null;
  stockLevels: { onHand: string; reserved: string; avgCost: string; warehouse: { id: string; code: string; name: string } }[];
  priceListItems: { price: string; priceList: { id: string; name: string } }[];
  movements: { id: string; type: string; quantity: string; unitCost: string; balanceAfter: string; refNumber: string; createdAt: string; warehouse: { code: string } }[];
  sales: { month: string; quantity: string; revenue: string }[];
}

export default function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useSession();
  const [edit, setEdit] = useState(false);
  const { data: p, isLoading } = useGet<ProductDetail>(`/products/${id}`);
  if (isLoading || !p) return <DetailSkeleton />;

  const onHand = p.stockLevels.reduce((s, l) => s + Number(l.onHand), 0);
  const reserved = p.stockLevels.reduce((s, l) => s + Number(l.reserved), 0);
  const value = p.stockLevels.reduce((s, l) => s + Number(l.onHand) * Number(l.avgCost), 0);
  const margin = Number(p.salePrice) > 0 ? (Number(p.salePrice) - Number(p.costPrice)) / Number(p.salePrice) : 0;
  const revenue12 = p.sales.reduce((s, m) => s + Number(m.revenue), 0);
  const maxWh = Math.max(1, ...p.stockLevels.map((l) => Number(l.onHand)));

  return (
    <>
      <DetailHeader
        back={{ href: '/products', label: 'Products' }}
        eyebrow={p.category?.name ?? 'Uncategorised'}
        title={p.name}
        badge={<Badge tone={p.isActive ? 'success' : 'neutral'} dot>{p.isActive ? 'Active' : 'Inactive'}</Badge>}
        meta={
          <>
            <span className="font-mono">{p.sku}</span>
            {p.barcode && <span className="font-mono">{p.barcode}</span>}
            <span>{p.unit.name}</span>
          </>
        }
        actions={can('catalog.write') && <button className="btn-ghost" onClick={() => setEdit(true)}><Pencil className="size-4" /> Edit</button>}
      />
      <StatGrid>
        <StatCard i={0} hero icon={Boxes} label="On hand" value={`${fmtQty(onHand)} ${p.unit.code}`} hint={`${fmtQty(onHand - reserved)} available · ${fmtQty(reserved)} reserved`} tone={onHand - reserved < Number(p.reorderPoint) ? 'warning' : 'neutral'} />
        <StatCard i={1} icon={Coins} label="Stock value" value={formatMoney(value)} hint="At moving average cost" />
        <StatCard i={2} icon={Percent} label="List margin" value={`${(margin * 100).toFixed(1)}%`} hint={`${formatMoney(p.salePrice)} sale · ${formatMoney(p.costPrice)} cost`} />
        <StatCard i={3} icon={TrendingUp} label="Revenue (12 mo)" value={formatMoney(revenue12)} hint={`${fmtQty(p.sales.reduce((s, m) => s + Number(m.quantity), 0))} units sold`} />
      </StatGrid>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Monthly sales" subtitle="Net revenue from issued invoices" />
          {p.sales.length ? (
            <div className="h-64 px-2 pt-4 pb-2">
              <ResponsiveContainer>
                <BarChart data={p.sales.map((s) => ({ month: s.month, revenue: Number(s.revenue) }))}>
                  <XAxis dataKey="month" tick={AXIS.tick} axisLine={false} tickLine={false} tickFormatter={(m: string) => new Date(`${m}-01`).toLocaleDateString('en-GB', { month: 'short' })} />
                  <Tooltip cursor={{ fill: 'rgba(255,255,255,.03)' }} content={(c) => <ChartTooltip {...c} format={(v) => formatMoney(v)} />} />
                  <Bar dataKey="revenue" name="Revenue" fill={SERIES[0]} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <Empty title="No sales yet" />
          )}
        </Card>
        <Card className="p-5">
          <h3 className="text-sm font-semibold text-zinc-100">Details</h3>
          <KeyValues
            className="mt-2"
            items={[
              ['Sale price', formatMoney(p.salePrice)],
              ['Cost price', formatMoney(p.costPrice)],
              ['VAT', p.vatCategory === 'standard' ? 'Standard 5%' : p.vatCategory === 'zero' ? 'Zero rated' : 'Exempt'],
              ['Reorder point', fmtQty(p.reorderPoint)],
              ['Reorder quantity', fmtQty(p.reorderQty)],
              ['Batch tracking', p.trackBatches ? 'Yes' : 'No'],
              ...p.priceListItems.map((i) => [i.priceList.name, formatMoney(i.price)] as [string, string]),
            ]}
          />
        </Card>
      </div>

      <SectionTitle>Stock by warehouse</SectionTitle>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {p.stockLevels.map((l) => (
          <Card key={l.warehouse.id} className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-zinc-200">{l.warehouse.name}</span>
              <span className="font-mono text-xs text-zinc-500">{l.warehouse.code}</span>
            </div>
            <p className="mt-2 text-xl font-semibold text-white tabular-nums">{fmtQty(l.onHand)}</p>
            <Progress value={Number(l.onHand) / maxWh} className="mt-2" />
            <p className="mt-2 text-xs text-zinc-500">
              {fmtQty(Number(l.onHand) - Number(l.reserved))} available · avg {formatMoney(l.avgCost)}
            </p>
          </Card>
        ))}
      </div>

      <SectionTitle>Recent movements</SectionTitle>
      <DataTable
        rows={p.movements}
        rowKey={(m) => m.id}
        columns={[
          { key: 'when', header: 'When', cell: (m) => fmtDateTime(m.createdAt) },
          { key: 'type', header: 'Type', cell: (m) => <Badge tone={Number(m.quantity) > 0 ? 'success' : 'crimson'}>{humanize(m.type)}</Badge> },
          { key: 'ref', header: 'Reference', cell: (m) => <span className="font-mono text-xs">{m.refNumber}</span> },
          { key: 'wh', header: 'Warehouse', cell: (m) => m.warehouse.code },
          { key: 'qty', header: 'Quantity', align: 'right', cell: (m) => <span className={Number(m.quantity) > 0 ? 'text-success' : 'text-crimson-300'}>{Number(m.quantity) > 0 ? '+' : ''}{fmtQty(m.quantity)}</span> },
          { key: 'bal', header: 'Balance', align: 'right', cell: (m) => fmtQty(m.balanceAfter) },
        ]}
        mobile={{ title: (m) => `${humanize(m.type)} · ${m.refNumber}`, subtitle: (m) => `${m.warehouse.code} · ${fmtDateTime(m.createdAt)}`, trailing: (m) => `${Number(m.quantity) > 0 ? '+' : ''}${fmtQty(m.quantity)}` }}
      />
      <ProductSheet open={edit} onOpenChange={setEdit} product={p} />
    </>
  );
}
