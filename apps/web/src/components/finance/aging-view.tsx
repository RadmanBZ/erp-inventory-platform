'use client';

import dynamic from 'next/dynamic';
import { Card, CardHeader } from '@/components/ui/card';
import { DataTable } from '@/components/ui/data-table';
import { PageHeader } from '@/components/ui/page-header';
import { StatCard, StatGrid } from '@/components/ui/stat';
import { useGet } from '@/hooks/use-list';
import { formatMoney } from '@/lib/format';

const AgingChart = dynamic(() => import('@/app/(app)/dashboard/aging-chart'), { ssr: false, loading: () => <div className="skeleton m-5 h-[210px]" /> });

type Bucket = 'current' | 'd30' | 'd60' | 'd90' | 'd90plus' | 'total';
interface Row extends Record<Bucket, string> { partyId: string; party: string }
interface Aging { rows: Row[]; totals: Record<Bucket, string> }

const BUCKETS: [Exclude<Bucket, 'total'>, string][] = [['current', 'Not due'], ['d30', '1–30'], ['d60', '31–60'], ['d90', '61–90'], ['d90plus', '90+']];

/** Receivables or payables aging: KPI strip, bucket chart and a per-party breakdown. */
export function AgingView({ kind }: { kind: 'receivables' | 'payables' }) {
  const { data, isLoading } = useGet<Aging>(`/${kind}`);
  const t = data?.totals;
  const overdue = t ? Number(t.total) - Number(t.current) : 0;
  const ar = kind === 'receivables';
  return (
    <>
      <PageHeader
        eyebrow="Finance"
        title={ar ? 'Receivables' : 'Payables'}
        description={ar ? 'Who owes you, and how late. Buckets count days past the due date.' : 'What you owe suppliers, and when it falls due.'}
      />
      <StatGrid>
        <StatCard i={0} hero label={ar ? 'Total receivable' : 'Total payable'} value={t ? formatMoney(t.total) : '—'} hint={`${data?.rows.length ?? 0} ${ar ? 'customers' : 'suppliers'}`} />
        <StatCard i={1} label="Not yet due" value={t ? formatMoney(t.current) : '—'} />
        <StatCard i={2} label="Overdue" value={t ? formatMoney(overdue) : '—'} tone={overdue > 0 ? 'danger' : 'neutral'} hint={t && Number(t.total) ? `${Math.round((overdue / Number(t.total)) * 100)}% of the book` : undefined} />
        <StatCard i={3} label="Over 90 days" value={t ? formatMoney(t.d90plus) : '—'} tone={t && Number(t.d90plus) > 0 ? 'warning' : 'neutral'} />
      </StatGrid>
      <Card className="mb-6">
        <CardHeader title="Aging profile" subtitle="Outstanding balance by days past due" />
        {t ? <AgingChart data={BUCKETS.map(([k, label]) => ({ bucket: label, amount: Number(t[k]) }))} /> : <div className="skeleton m-5 h-[210px]" />}
      </Card>
      <DataTable
        rows={data?.rows}
        loading={isLoading}
        rowKey={(r) => r.partyId}
        href={ar ? (r) => `/customers/${r.partyId}` : undefined}
        columns={[
          { key: 'p', header: ar ? 'Customer' : 'Supplier', cell: (r) => r.party, sort: (r) => r.party },
          ...BUCKETS.map(([k, label]) => ({
            key: k,
            header: label,
            align: 'right' as const,
            hideOnMobile: true,
            sort: (r: Row) => Number(r[k]),
            cell: (r: Row) => <span className={Number(r[k]) === 0 ? 'text-zinc-700' : k === 'current' ? 'text-zinc-300' : k === 'd90plus' ? 'text-danger' : 'text-crimson-300'}>{Number(r[k]) === 0 ? '—' : formatMoney(r[k])}</span>,
          })),
          { key: 'total', header: 'Total', align: 'right', sort: (r) => Number(r.total), cell: (r) => <span className="font-medium text-zinc-100">{formatMoney(r.total)}</span> },
        ]}
        mobile={{ title: (r) => r.party, subtitle: (r) => `Overdue ${formatMoney(Number(r.total) - Number(r.current))}`, trailing: (r) => formatMoney(r.total) }}
        empty={{ title: ar ? 'Nothing outstanding' : 'No open bills' }}
      />
    </>
  );
}
