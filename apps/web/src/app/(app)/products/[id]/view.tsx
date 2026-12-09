'use client';

import { Boxes, Coins, Pencil, Percent, TrendingUp } from 'lucide-react';
import { dateLocale, t, tr } from '@/lib/i18n';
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
        back={{ href: '/products', label: t('Products') }}
        eyebrow={p.category?.name ?? t('Uncategorised')}
        title={p.name}
        badge={<Badge tone={p.isActive ? 'success' : 'neutral'} dot>{p.isActive ? t('Active') : t('Inactive')}</Badge>}
        meta={
          <>
            <span className="font-mono">{p.sku}</span>
            {p.barcode && <span className="font-mono">{p.barcode}</span>}
            <span>{tr(p.unit.name)}</span>
          </>
        }
        actions={can('catalog.write') && <button className="btn-ghost" onClick={() => setEdit(true)}><Pencil className="size-4" /> {t('Edit')}</button>}
      />
      <StatGrid>
        <StatCard i={0} hero icon={Boxes} label={t('On hand')} value={`${fmtQty(onHand)} ${p.unit.code}`} hint={t('{fmtQty} available · {fmtQty2} reserved', {
          fmtQty: fmtQty(onHand - reserved),
          fmtQty2: fmtQty(reserved)
        })} tone={onHand - reserved < Number(p.reorderPoint) ? 'warning' : 'neutral'} />
        <StatCard i={1} icon={Coins} label={t('Stock value')} value={formatMoney(value)} hint={t('At moving average cost')} />
        <StatCard i={2} icon={Percent} label={t('List margin')} value={`${(margin * 100).toFixed(1)}%`} hint={t('{formatMoney} sale · {formatMoney2} cost', {
          formatMoney: formatMoney(p.salePrice),
          formatMoney2: formatMoney(p.costPrice)
        })} />
        <StatCard i={3} icon={TrendingUp} label={t('Revenue (12 mo)')} value={formatMoney(revenue12)} hint={t('{fmtQty} units sold', {
          fmtQty: fmtQty(p.sales.reduce((s, m) => s + Number(m.quantity), 0))
        })} />
      </StatGrid>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title={t('Monthly sales')} subtitle={t('Net revenue from issued invoices')} />
          {p.sales.length ? (
            <div className="h-64 px-2 pt-4 pb-2">
              <ResponsiveContainer>
                <BarChart data={p.sales.map((s) => ({ month: s.month, revenue: Number(s.revenue) }))}>
                  <XAxis dataKey="month" tick={AXIS.tick} axisLine={false} tickLine={false} tickFormatter={(m: string) => new Date(`${m}-01`).toLocaleDateString(dateLocale(), { month: 'short' })} />
                  <Tooltip cursor={{ fill: 'rgba(255,255,255,.03)' }} content={(c) => <ChartTooltip {...c} format={(v) => formatMoney(v)} />} />
                  <Bar dataKey="revenue" name={t('Revenue')} fill={SERIES[0]} radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <Empty title={t('No sales yet')} />
          )}
        </Card>
        <Card className="p-5">
          <h3 className="text-sm font-semibold text-zinc-100">{t('Details')}</h3>
          <KeyValues
            className="mt-2"
            items={[
              ['Sale price', formatMoney(p.salePrice)],
              ['Cost price', formatMoney(p.costPrice)],
              ['VAT', p.vatCategory === 'standard' ? t('Standard 5%') : p.vatCategory === 'zero' ? t('Zero rated') : t('Exempt')],
              ['Reorder point', fmtQty(p.reorderPoint)],
              ['Reorder quantity', fmtQty(p.reorderQty)],
              ['Batch tracking', p.trackBatches ? t('Yes') : t('No')],
              ...p.priceListItems.map((i) => [i.priceList.name, formatMoney(i.price)] as [string, string]),
            ]}
          />
        </Card>
      </div>

      <SectionTitle>{t('Stock by warehouse')}</SectionTitle>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {p.stockLevels.map((l) => (
          <Card key={l.warehouse.id} className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-sm text-zinc-200">{tr(l.warehouse.name)}</span>
              <span className="font-mono text-xs text-zinc-500">{l.warehouse.code}</span>
            </div>
            <p className="mt-2 text-xl font-semibold text-white tabular-nums">{fmtQty(l.onHand)}</p>
            <Progress value={Number(l.onHand) / maxWh} className="mt-2" />
            <p className="mt-2 text-xs text-zinc-500">
              {t('{fmtQty} available · avg {formatMoney}', {
                fmtQty: fmtQty(Number(l.onHand) - Number(l.reserved)),
                formatMoney: formatMoney(l.avgCost)
              })}
            </p>
          </Card>
        ))}
      </div>

      <SectionTitle>{t('Recent movements')}</SectionTitle>
      <DataTable
        rows={p.movements}
        rowKey={(m) => m.id}
        columns={[
          { key: 'when', header: t('When'), cell: (m) => fmtDateTime(m.createdAt) },
          { key: 'type', header: t('Type'), cell: (m) => <Badge tone={Number(m.quantity) > 0 ? 'success' : 'crimson'}>{humanize(m.type)}</Badge> },
          { key: 'ref', header: t('Reference'), cell: (m) => <span className="font-mono text-xs">{m.refNumber}</span> },
          { key: 'wh', header: t('Warehouse'), cell: (m) => m.warehouse.code },
          { key: 'qty', header: t('Quantity'), align: 'right', cell: (m) => <span className={Number(m.quantity) > 0 ? 'text-success' : 'text-crimson-300'}>{Number(m.quantity) > 0 ? '+' : ''}{fmtQty(m.quantity)}</span> },
          { key: 'bal', header: t('Balance'), align: 'right', cell: (m) => fmtQty(m.balanceAfter) },
        ]}
        mobile={{ title: (m) => `${humanize(m.type)} · ${m.refNumber}`, subtitle: (m) => `${m.warehouse.code} · ${fmtDateTime(m.createdAt)}`, trailing: (m) => `${Number(m.quantity) > 0 ? '+' : ''}${fmtQty(m.quantity)}` }}
      />
      <ProductSheet open={edit} onOpenChange={setEdit} product={p} />
    </>
  );
}
