'use client';

import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Boxes,
  ClipboardList,
  HandCoins,
  PackagePlus,
  Percent,
  Plus,
  TrendingUp,
  Warehouse,
} from 'lucide-react';
import { motion } from 'motion/react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Sparkline } from '@/components/charts/sparkline';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader } from '@/components/ui/card';
import { Empty } from '@/components/ui/empty';
import { PageHeader } from '@/components/ui/page-header';
import { Segmented } from '@/components/ui/segmented';
import { useDashboard, type DashboardData } from '@/hooks/use-dashboard';
import { cn } from '@/lib/cn';
import { formatCompact, fmtQty, timeAgo } from '@/lib/format';
import { useSession } from '@/providers/session';

const RevenueChart = dynamic(() => import('./revenue-chart'), { ssr: false, loading: () => <ChartSkeleton /> });
const CategoryDonut = dynamic(() => import('./category-donut'), { ssr: false, loading: () => <ChartSkeleton /> });
const AgingChart = dynamic(() => import('./aging-chart'), { ssr: false, loading: () => <ChartSkeleton /> });

const rise = (i: number) => ({
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  transition: { delay: 0.05 * i, duration: 0.55, ease: [0.16, 1, 0.3, 1] as const },
});

const omr = (n: number) => `OMR ${n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

export function DashboardView() {
  const { user } = useSession();
  const { data, isLoading } = useDashboard();
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <>
      <PageHeader
        eyebrow={new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
        title={
          <>
            {greeting}, <span className="text-gradient">{user.name.split(' ')[0]}</span>
          </>
        }
        description="Here is how stock, sales and cash are moving across your warehouses."
        actions={
          <>
            <Link href="/goods-receipts" className="btn-ghost">
              <PackagePlus className="size-4" /> Receive goods
            </Link>
            <Link href="/sales-orders/new" className="btn-primary">
              <Plus className="size-4" /> New sales order
            </Link>
          </>
        }
      />
      {isLoading || !data ? <DashboardSkeleton /> : <DashboardBody data={data} />}
    </>
  );
}

function DashboardBody({ data }: { data: DashboardData }) {
  const { kpis } = data;
  const revenue = Number(kpis.revenue30d);
  const prev = Number(kpis.revenuePrev30d);
  const delta = prev > 0 ? (revenue - prev) / prev : 0;
  const margin = revenue > 0 ? Number(kpis.grossProfit30d) / revenue : 0;
  const last30 = data.revenueSeries.slice(-30);

  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-12">
      {/* KPI row */}
      <motion.div {...rise(0)} className="col-span-2 md:col-span-1 xl:col-span-3">
        <Card hero className="h-full overflow-hidden p-5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-xs font-medium text-crimson-100/80">
              <span className="grid size-7 place-items-center rounded-lg bg-white/10 ring-1 ring-white/15">
                <TrendingUp className="size-3.5 text-white" />
              </span>
              Revenue · last 30 days
            </span>
            <Delta value={delta} />
          </div>
          <div className="mt-4 flex items-end justify-between gap-4">
            <div>
              <p className="text-[30px] leading-none font-semibold tracking-tight text-white tabular-nums">
                <span className="mr-1.5 text-base font-medium text-crimson-200/70">OMR</span>
                <AnimatedNumber value={revenue} />
              </p>
              <p className="mt-2 text-xs text-crimson-100/60">vs OMR {formatCompact(prev)} the 30 days before</p>
            </div>
            <div className="h-14 w-28 shrink-0">
              <Sparkline data={last30.map((p) => p.revenue)} color="#f0a1ae" />
            </div>
          </div>
        </Card>
      </motion.div>

      <Kpi
        i={1}
        icon={Percent}
        label="Gross margin"
        value={<AnimatedNumber value={margin * 100} format={(n) => `${n.toFixed(1)}%`} />}
        sub={`OMR ${formatCompact(kpis.grossProfit30d)} gross profit`}
        spark={last30.map((p) => p.revenue - p.cost)}
        sparkColor="#00a888"
        className="col-span-2 md:col-span-1"
      />
      <Kpi
        i={2}
        icon={Boxes}
        label="Inventory value"
        value={<AnimatedNumber value={Number(kpis.inventoryValue)} format={(n) => `OMR ${formatCompact(n)}`} />}
        sub={`${kpis.lowStockCount} SKUs below reorder point`}
        alert={kpis.lowStockCount > 0}
        href="/inventory?filter=low"
      />
      <Kpi
        i={3}
        icon={HandCoins}
        label="Receivables open"
        value={<AnimatedNumber value={Number(kpis.receivablesOpen)} format={(n) => `OMR ${formatCompact(n)}`} />}
        sub={`OMR ${formatCompact(kpis.receivablesOverdue)} overdue`}
        alert={Number(kpis.receivablesOverdue) > 0}
        href="/receivables"
      />

      {/* Revenue trend + category mix */}
      <motion.div {...rise(4)} className="col-span-2 xl:col-span-8">
        <RevenueCard series={data.revenueSeries} />
      </motion.div>
      <motion.div {...rise(5)} className="col-span-2 xl:col-span-4">
        <Card className="h-full">
          <CardHeader title="Sales by category" subtitle="Net revenue, last 30 days" />
          <CategoryDonut data={data.salesByCategory} />
        </Card>
      </motion.div>

      {/* Operational lists */}
      <motion.div {...rise(6)} className="col-span-2 md:col-span-1 xl:col-span-4">
        <Card className="h-full">
          <CardHeader
            title="Top products"
            subtitle="By revenue, last 30 days"
            action={<Link href="/reports" className="text-xs text-crimson-300 hover:text-crimson-200">Reports</Link>}
          />
          <TopProducts rows={data.topProducts} />
        </Card>
      </motion.div>
      <motion.div {...rise(7)} className="col-span-2 md:col-span-1 xl:col-span-4">
        <Card className="h-full">
          <CardHeader
            title="Low stock"
            subtitle="Available below reorder point"
            action={<Badge tone="danger">{data.kpis.lowStockCount}</Badge>}
          />
          <LowStock rows={data.lowStock} />
        </Card>
      </motion.div>
      <motion.div {...rise(8)} className="col-span-2 xl:col-span-4">
        <Card className="h-full">
          <CardHeader title="Receivables aging" subtitle="Unpaid invoices by days overdue" />
          <AgingChart data={data.receivablesAging} />
        </Card>
      </motion.div>

      {/* Warehouses + activity */}
      <motion.div {...rise(9)} className="col-span-2 xl:col-span-5">
        <Card className="h-full">
          <CardHeader
            title="Warehouses"
            subtitle="Stock value at average cost"
            action={
              <span className="flex gap-1.5 text-xs text-zinc-500">
                <ClipboardList className="size-3.5" /> {data.kpis.openSalesOrders} open SO ·{' '}
                {data.kpis.openPurchaseOrders} open PO
              </span>
            }
          />
          <Warehouses rows={data.warehouses} />
        </Card>
      </motion.div>
      <motion.div {...rise(10)} className="col-span-2 xl:col-span-7">
        <Card className="h-full">
          <CardHeader
            title="Recent activity"
            subtitle="From the audit trail"
            action={<Link href="/admin/audit" className="text-xs text-crimson-300 hover:text-crimson-200">View all</Link>}
          />
          <Activity rows={data.recentActivity} />
        </Card>
      </motion.div>
    </div>
  );
}

function RevenueCard({ series }: { series: DashboardData['revenueSeries'] }) {
  const [range, setRange] = useState<'30' | '90'>('90');
  const total = useMemo(() => series.slice(-Number(range)).reduce((s, p) => s + p.revenue, 0), [series, range]);
  // Daily sales swing with the working week; a trailing 7-day average shows the trend instead.
  const shown = useMemo(() => {
    const avg = series.map((p, i) => {
      const w = series.slice(Math.max(0, i - 6), i + 1);
      return { date: p.date, revenue: w.reduce((s, x) => s + x.revenue, 0) / w.length, cost: w.reduce((s, x) => s + x.cost, 0) / w.length };
    });
    return avg.slice(-Number(range));
  }, [series, range]);
  return (
    <Card className="h-full">
      <CardHeader
        title="Revenue and cost of goods"
        subtitle={`OMR ${formatCompact(total)} in the last ${range} days · 7-day average per day`}
        action={
          <Segmented
            value={range}
            onChange={setRange}
            options={[
              { value: '30', label: '30D' },
              { value: '90', label: '90D' },
            ]}
          />
        }
      />
      <RevenueChart data={shown} />
    </Card>
  );
}

function Kpi({
  i,
  icon: Icon,
  label,
  value,
  sub,
  spark,
  sparkColor,
  alert,
  href,
  className,
}: {
  i: number;
  icon: React.ElementType;
  label: string;
  value: React.ReactNode;
  sub: string;
  spark?: number[];
  sparkColor?: string;
  alert?: boolean;
  href?: string;
  className?: string;
}) {
  const body = (
    <Card className="group h-full p-4 transition-transform sm:p-5 duration-300 hover:-translate-y-0.5">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 text-xs font-medium text-zinc-400">
          <span className="grid size-7 place-items-center rounded-lg bg-white/[0.05] ring-1 ring-white/[0.08]">
            <Icon className="size-3.5 text-crimson-300" />
          </span>
          {label}
        </span>
        {href && <ArrowUpRight className="size-4 text-zinc-600 transition group-hover:text-crimson-300" />}
      </div>
      <div className="mt-4 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xl leading-none font-semibold sm:text-[26px] tracking-tight text-white tabular-nums">{value}</p>
          <p className={cn('mt-2 flex items-center gap-1 text-xs', alert ? 'text-warning' : 'text-zinc-500')}>
            {alert && <AlertTriangle className="size-3" />}
            {sub}
          </p>
        </div>
        {spark && (
          <div className="hidden h-12 w-24 shrink-0 min-[400px]:block">
            <Sparkline data={spark} color={sparkColor} />
          </div>
        )}
      </div>
    </Card>
  );
  return (
    <motion.div {...rise(i)} className={cn('col-span-1 xl:col-span-3', className)}>
      {href ? <Link href={href}>{body}</Link> : body}
    </motion.div>
  );
}

function Delta({ value }: { value: number }) {
  const up = value >= 0;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset',
        up ? 'bg-success/15 text-emerald-300 ring-success/30' : 'bg-danger/15 text-red-300 ring-danger/30',
      )}
    >
      {up ? <ArrowUpRight className="size-3" /> : <ArrowDownRight className="size-3" />}
      {(Math.abs(value) * 100).toFixed(1)}%
    </span>
  );
}

function TopProducts({ rows }: { rows: DashboardData['topProducts'] }) {
  if (!rows.length) return <Empty title="No sales yet" hint="Invoice a sales order to see your best sellers." />;
  const max = Math.max(...rows.map((r) => r.revenue));
  return (
    <ul className="space-y-3.5 p-5">
      {rows.map((r, i) => (
        <li key={r.id}>
          <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
            <Link href={`/products/${r.id}`} className="flex min-w-0 items-center gap-2.5 hover:text-white">
              <span className="w-4 font-mono text-[11px] text-zinc-600">{i + 1}</span>
              <span className="truncate text-zinc-200">{r.name}</span>
            </Link>
            <span className="shrink-0 font-mono text-xs text-zinc-400 tabular-nums">{omr(r.revenue)}</span>
          </div>
          <div className="ml-6.5 h-1.5 overflow-hidden rounded-full bg-white/[0.04]">
            <motion.div
              className="h-full rounded-full bg-gradient-to-r from-crimson-700 via-crimson-500 to-crimson-300"
              initial={{ width: 0 }}
              animate={{ width: `${(r.revenue / max) * 100}%` }}
              transition={{ delay: 0.3 + i * 0.06, duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

function LowStock({ rows }: { rows: DashboardData['lowStock'] }) {
  if (!rows.length) return <Empty icon={Boxes} title="All stocked up" hint="Nothing is below its reorder point." />;
  return (
    <ul className="divide-y divide-white/[0.04] px-2 py-2">
      {rows.map((r) => {
        const pct = r.reorderPoint > 0 ? Math.min(1, r.available / r.reorderPoint) : 0;
        return (
          <li key={`${r.productId}-${r.warehouse}`} className="flex items-center gap-3 rounded-xl px-3 py-2.5">
            <div className="relative size-9 shrink-0">
              <svg viewBox="0 0 36 36" className="size-9 -rotate-90">
                <circle cx="18" cy="18" r="15" fill="none" stroke="rgba(255,255,255,.06)" strokeWidth="3" />
                <circle
                  cx="18"
                  cy="18"
                  r="15"
                  fill="none"
                  stroke={pct < 0.35 ? '#e0526a' : '#d9a441'}
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeDasharray={`${pct * 94.2} 94.2`}
                />
              </svg>
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm text-zinc-200">{r.name}</p>
              <p className="truncate text-[11px] text-zinc-500">
                {r.sku} · {r.warehouse}
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono text-sm text-zinc-100 tabular-nums">{fmtQty(r.available)}</p>
              <p className="text-[11px] text-zinc-600">min {fmtQty(r.reorderPoint)}</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function Warehouses({ rows }: { rows: DashboardData['warehouses'] }) {
  const total = rows.reduce((s, r) => s + r.value, 0) || 1;
  return (
    <div className="p-5">
      <div className="mb-5 flex h-3 gap-[2px] overflow-hidden rounded-full">
        {rows.map((r, i) => (
          <motion.div
            key={r.id}
            title={`${r.name}: ${omr(r.value)}`}
            className="h-full first:rounded-l-full last:rounded-r-full"
            style={{ background: ['#d0435e', '#00a888', '#d28e05', '#338ced'][i % 4] }}
            initial={{ width: 0 }}
            animate={{ width: `${(r.value / total) * 100}%` }}
            transition={{ delay: 0.2 + i * 0.08, duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
          />
        ))}
      </div>
      <ul className="grid gap-2.5 sm:grid-cols-2">
        {rows.map((r, i) => (
          <li key={r.id} className="flex items-center gap-3 rounded-xl bg-white/[0.02] p-3 ring-1 ring-white/[0.05]">
            <span
              className="grid size-9 place-items-center rounded-lg"
              style={{ background: `${['#d0435e', '#00a888', '#d28e05', '#338ced'][i % 4]}22` }}
            >
              <Warehouse className="size-4" style={{ color: ['#d0435e', '#00a888', '#d28e05', '#338ced'][i % 4] }} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm text-zinc-200">{r.name}</p>
              <p className="text-[11px] text-zinc-500">
                {r.code} · {r.skus} SKUs
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono text-sm text-zinc-100 tabular-nums">{formatCompact(r.value)}</p>
              <p className="text-[11px] text-zinc-600">{((r.value / total) * 100).toFixed(0)}%</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Activity({ rows }: { rows: DashboardData['recentActivity'] }) {
  if (!rows.length) return <Empty title="No activity yet" />;
  return (
    <ol className="relative space-y-1 p-5 before:absolute before:top-7 before:bottom-7 before:left-[33px] before:w-px before:bg-gradient-to-b before:from-crimson-500/50 before:to-transparent">
      {rows.map((r) => (
        <li key={r.id} className="relative flex items-start gap-3 rounded-xl px-2 py-2">
          <span className="relative z-10 mt-1 grid size-4 place-items-center rounded-full bg-ink-900 ring-2 ring-crimson-500/60">
            <span className="size-1.5 rounded-full bg-crimson-300" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm text-zinc-200">{r.summary}</p>
            <p className="mt-0.5 text-[11px] text-zinc-500">
              {r.actor ?? 'System'} · {timeAgo(r.createdAt)}
            </p>
          </div>
          <Badge className="hidden sm:inline-flex">{r.entity}</Badge>
        </li>
      ))}
    </ol>
  );
}

function ChartSkeleton() {
  return <div className="skeleton m-5 h-[260px]" />;
}

function DashboardSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-12" aria-busy="true" aria-label="Loading dashboard">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="skeleton col-span-2 h-[150px] rounded-2xl md:col-span-1 xl:col-span-3" />
      ))}
      <div className="skeleton col-span-2 h-[360px] rounded-2xl xl:col-span-8" />
      <div className="skeleton col-span-2 h-[360px] rounded-2xl xl:col-span-4" />
      <div className="skeleton col-span-2 h-[320px] rounded-2xl xl:col-span-4" />
      <div className="skeleton col-span-2 h-[320px] rounded-2xl xl:col-span-4" />
      <div className="skeleton col-span-2 h-[320px] rounded-2xl xl:col-span-4" />
    </div>
  );
}
