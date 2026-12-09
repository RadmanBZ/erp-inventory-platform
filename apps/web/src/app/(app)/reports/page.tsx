'use client';
import { Boxes, Coins, Percent, ShoppingBag, Truck } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartTooltip } from '@/components/charts/chart-tooltip';
import { AXIS, SERIES } from '@/components/charts/palette';
import { Card, CardHeader } from '@/components/ui/card';
import { DataTable } from '@/components/ui/data-table';
import { PageHeader } from '@/components/ui/page-header';
import { Segmented } from '@/components/ui/segmented';
import { StatCard, StatGrid } from '@/components/ui/stat';
import { useGet } from '@/hooks/use-list';
import { fmtDate, fmtQty, formatCompact, formatMoney } from '@/lib/format';
import { t } from '@/lib/i18n';

interface Overview {
  monthly: { month: string; revenue: number; cost: number; margin: number; invoices: number }[];
  topCustomers: { id: string; name: string; revenue: number; invoices: number }[];
  topProducts: { id: string; sku: string; name: string; revenue: number; cost: number; quantity: number; margin: number }[];
  valuation: { name: string; value: number; units: number }[];
  supplierSpend: { id: string; name: string; spend: number; orders: number }[];
  slowMovers: { id: string; sku: string; name: string; onHand: number; value: number; lastSale: string | null }[];
}

type Tab = 'sales' | 'inventory' | 'purchasing';
const money = (v: number) => formatMoney(v);

export default function ReportsPage() {
  const [months, setMonths] = useState<'6' | '12'>('12');
  const [tab, setTab] = useState<Tab>('sales');
  const { data } = useGet<Overview>('/reports/overview', { months });
  const rev = data?.monthly.reduce((s, m) => s + m.revenue, 0) ?? 0;
  const cost = data?.monthly.reduce((s, m) => s + m.cost, 0) ?? 0;
  const invoices = data?.monthly.reduce((s, m) => s + m.invoices, 0) ?? 0;
  const stock = data?.valuation.reduce((s, v) => s + v.value, 0) ?? 0;
  // The current month is partial; charting it looks like a collapse, so plot completed months only.
  const thisMonth = new Date().toISOString().slice(0, 7);
  const completed = data?.monthly.filter((m) => m.month !== thisMonth) ?? [];
  const mtd = data?.monthly.find((m) => m.month === thisMonth);

  return (
    <>
      <PageHeader
        eyebrow={t('Insights')}
        title={t('Reports')}
        description={t(
          'Revenue, margin, stock value and spend. Revenue excludes VAT; cost is weighted average cost at the time of delivery.'
        )}
        actions={<Segmented value={months} onChange={setMonths} options={[{ value: '6', label: '6 months' }, { value: '12', label: '12 months' }]} />}
      />
      <StatGrid>
        <StatCard i={0} hero icon={Coins} label={t('Revenue')} value={data ? formatMoney(rev) : '—'} hint={t('{invoices} invoices', {
          invoices
        })} />
        <StatCard i={1} icon={Percent} label={t('Gross margin')} value={rev ? `${(((rev - cost) / rev) * 100).toFixed(1)}%` : '—'} hint={data ? t('{formatMoney} gross profit', {
          formatMoney: formatMoney(rev - cost)
        }) : undefined} />
        <StatCard i={2} icon={ShoppingBag} label={t('Avg invoice')} value={invoices ? formatMoney(rev / invoices) : '—'} />
        <StatCard i={3} icon={Boxes} label={t('Stock value')} value={data ? formatMoney(stock) : '—'} hint={t('At average cost')} />
      </StatGrid>
      <div className="mb-5">
        <Segmented value={tab} onChange={setTab} options={[{ value: 'sales', label: t('Sales') }, { value: 'inventory', label: t('Inventory') }, { value: 'purchasing', label: t('Purchasing') }]} />
      </div>
      {!data ? (
        <div className="grid gap-4 lg:grid-cols-2"><div className="skeleton h-80" /><div className="skeleton h-80" /></div>
      ) : tab === 'sales' ? (
        <div className="space-y-4">
          <Card>
            <CardHeader title={t('Revenue and cost of sales')} subtitle={t('Completed months, OMR') + (mtd ? t(' · this month so far {amount}', { amount: formatMoney(mtd.revenue) }) : '')} />
            <div className="h-80 px-2 pt-4 pb-3">
              <ResponsiveContainer>
                <AreaChart data={completed}>
                  <defs>
                    {[0, 1].map((i) => (
                      <linearGradient key={i} id={`rep-${i}`} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0" stopColor={SERIES[i]} stopOpacity={0.35} />
                        <stop offset="1" stopColor={SERIES[i]} stopOpacity={0} />
                      </linearGradient>
                    ))}
                  </defs>
                  <CartesianGrid vertical={false} stroke={AXIS.stroke} />
                  <XAxis dataKey="month" tick={AXIS.tick} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(v: number) => formatCompact(v)} tick={AXIS.tick} axisLine={false} tickLine={false} width={44} />
                  <Tooltip content={(p) => <ChartTooltip {...p} format={money} />} />
                  <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: '#a1a1aa' }} />
                  <Area dataKey="revenue" name={t('Revenue')} stroke={SERIES[0]} strokeWidth={2} fill="url(#rep-0)" />
                  <Area dataKey="cost" name={t('Cost of sales')} stroke={SERIES[1]} strokeWidth={2} fill="url(#rep-1)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader title={t('Top customers')} subtitle={t('By revenue')} />
              <HBars data={data.topCustomers.map((c) => ({ label: c.name, value: c.revenue }))} color={SERIES[0]} />
            </Card>
            <div>
              <DataTable
                rows={data.topProducts}
                rowKey={(r) => r.id}
                href={(r) => `/products/${r.id}`}
                columns={[
                  { key: 'p', header: t('Top products'), cell: (r) => <span><span className="block">{r.name}</span><span className="font-mono text-[11px] font-normal text-zinc-500">{r.sku}</span></span> },
                  { key: 'q', header: t('Units'), align: 'right', cell: (r) => fmtQty(r.quantity), sort: (r) => r.quantity },
                  { key: 'r', header: t('Revenue'), align: 'right', cell: (r) => formatMoney(r.revenue), sort: (r) => r.revenue },
                  { key: 'm', header: t('Margin'), align: 'right', cell: (r) => <span className={r.margin < 0.1 ? 'text-warning' : 'text-success'}>{(r.margin * 100).toFixed(1)}%</span>, sort: (r) => r.margin },
                ]}
                mobile={{ title: (r) => r.name, subtitle: (r) => t('{fmtQty} units · {value}% margin', {
                  fmtQty: fmtQty(r.quantity),
                  value: (r.margin * 100).toFixed(1)
                }), trailing: (r) => formatMoney(r.revenue) }}
              />
            </div>
          </div>
        </div>
      ) : tab === 'inventory' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title={t('Stock value by category')} subtitle={t('On hand at average cost')} />
            <HBars data={data.valuation.map((v) => ({ label: v.name, value: v.value }))} color={SERIES[3]} />
          </Card>
          <div>
            <DataTable
              rows={data.slowMovers}
              rowKey={(r) => r.id}
              href={(r) => `/products/${r.id}`}
              empty={{ title: t('No slow movers'), hint: t('Everything in stock sold in the last 60 days.') }}
              columns={[
                { key: 'p', header: t('Slow movers · no sale in 60 days'), cell: (r) => <span><span className="block">{r.name}</span><span className="font-mono text-[11px] font-normal text-zinc-500">{r.sku}</span></span> },
                { key: 'o', header: t('On hand'), align: 'right', cell: (r) => fmtQty(r.onHand) },
                { key: 'l', header: t('Last sale'), cell: (r) => <span className="text-zinc-400">{fmtDate(r.lastSale)}</span> },
                { key: 'v', header: t('Tied up'), align: 'right', cell: (r) => <span className="text-warning">{formatMoney(r.value)}</span> },
              ]}
              mobile={{ title: (r) => r.name, subtitle: (r) => t('{fmtQty} on hand · last sale {fmtDate}', {
                fmtQty: fmtQty(r.onHand),
                fmtDate: fmtDate(r.lastSale)
              }), trailing: (r) => formatMoney(r.value) }}
            />
          </div>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title={t('Spend by supplier')} subtitle={t('Approved purchase orders, excluding VAT')} />
            <HBars data={data.supplierSpend.map((s) => ({ label: s.name, value: s.spend }))} color={SERIES[2]} />
          </Card>
          <Card className="p-5">
            <div className="flex items-center gap-3"><Truck className="size-5 text-crimson-300" /><h3 className="text-sm font-semibold text-zinc-100">{t('Supplier concentration')}</h3></div>
            <ul className="mt-4 space-y-3">
              {data.supplierSpend.map((s) => {
                const total = data.supplierSpend.reduce((a, b) => a + b.spend, 0);
                const pct = total ? s.spend / total : 0;
                return (
                  <li key={s.id}>
                    <div className="flex justify-between text-sm"><span className="text-zinc-300">{s.name}</span><span className="tabular-nums text-zinc-400">{t('{value}% · {orders} POs', {
                        value: (pct * 100).toFixed(1),
                        orders: s.orders
                      })}</span></div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.05]"><div className="h-full rounded-full bg-gradient-to-r from-crimson-700 to-crimson-400" style={{ width: `${pct * 100}%` }} /></div>
                  </li>
                );
              })}
            </ul>
            <p className="mt-5 text-xs text-zinc-500">{t('Open')} <Link href="/payables" className="text-crimson-300">{t('payables aging')}</Link> {t('for what is due.')}</p>
          </Card>
        </div>
      )}
    </>
  );
}

/** Horizontal bars: names stay readable on phones, one hue because it is one measure. */
function HBars({ data, color }: { data: { label: string; value: number }[]; color: string }) {
  return (
    <div className="px-2 pt-3 pb-3" style={{ height: Math.max(180, data.length * 34 + 30) }}>
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ left: 8, right: 24 }} barCategoryGap="24%">
          <CartesianGrid horizontal={false} stroke={AXIS.stroke} />
          <XAxis type="number" tickFormatter={(v: number) => formatCompact(v)} tick={AXIS.tick} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="label" width={150} tick={{ ...AXIS.tick, fill: '#a1a1aa' }} axisLine={false} tickLine={false} />
          <Tooltip cursor={{ fill: 'rgba(255,255,255,.03)' }} content={(p) => <ChartTooltip {...p} format={money} />} />
          <Bar dataKey="value" name={t('OMR')} fill={color} radius={[0, 4, 4, 0]} animationDuration={900} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
