'use client';
import dynamic from 'next/dynamic';
import { Card, CardHeader } from '@/components/ui/card';
import { DataTable } from '@/components/ui/data-table';
import { PageHeader } from '@/components/ui/page-header';
import { StatCard, StatGrid } from '@/components/ui/stat';
import { useGet } from '@/hooks/use-list';
import { formatMoney } from '@/lib/format';
import { t, tr } from '@/lib/i18n';

const AgingChart = dynamic(() => import('@/app/(app)/dashboard/aging-chart'), { ssr: false, loading: () => <div className="skeleton m-5 h-[210px]" /> });

type Bucket = 'current' | 'd30' | 'd60' | 'd90' | 'd90plus' | 'total';
interface Row extends Record<Bucket, string> { partyId: string; party: string }
interface Aging { rows: Row[]; totals: Record<Bucket, string> }

const BUCKETS: [Exclude<Bucket, 'total'>, string][] = [['current', 'Not due'], ['d30', '1–30'], ['d60', '31–60'], ['d90', '61–90'], ['d90plus', '90+']];

/** Receivables or payables aging: KPI strip, bucket chart and a per-party breakdown. */
export function AgingView({ kind }: { kind: 'receivables' | 'payables' }) {
  const { data, isLoading } = useGet<Aging>(`/${kind}`);
  const tx = data?.totals;
  const overdue = tx ? Number(tx.total) - Number(tx.current) : 0;
  const ar = kind === 'receivables';
  return (
    <>
      <PageHeader
        eyebrow={t('Finance')}
        title={ar ? t('Receivables') : t('Payables')}
        description={ar ? t('Who owes you, and how late. Buckets count days past the due date.') : t('What you owe suppliers, and when it falls due.')}
      />
      <StatGrid>
        <StatCard i={0} hero label={ar ? t('Total receivable') : t('Total payable')} value={tx ? formatMoney(tx.total) : '—'} hint={`${data?.rows.length ?? 0} ${ar ? 'customers' : 'suppliers'}`} />
        <StatCard i={1} label={t('Not yet due')} value={tx ? formatMoney(tx.current) : '—'} />
        <StatCard i={2} label={t('Overdue')} value={tx ? formatMoney(overdue) : '—'} tone={overdue > 0 ? 'danger' : 'neutral'} hint={tx && Number(tx.total) ? t('{total}% of the book', {
          total: Math.round((overdue / Number(tx.total)) * 100)
        }) : undefined} />
        <StatCard i={3} label={t('Over 90 days')} value={tx ? formatMoney(tx.d90plus) : '—'} tone={tx && Number(tx.d90plus) > 0 ? 'warning' : 'neutral'} />
      </StatGrid>
      <Card className="mb-6">
        <CardHeader title={t('Aging profile')} subtitle={t('Outstanding balance by days past due')} />
        {tx ? <AgingChart data={BUCKETS.map(([k, label]) => ({ bucket: tr(label), amount: Number(tx[k]) }))} /> : <div className="skeleton m-5 h-[210px]" />}
      </Card>
      <DataTable
        rows={data?.rows}
        loading={isLoading}
        rowKey={(r) => r.partyId}
        href={ar ? (r) => `/customers/${r.partyId}` : undefined}
        columns={[
          { key: 'p', header: ar ? t('Customer') : t('Supplier'), cell: (r) => r.party, sort: (r) => r.party },
          ...BUCKETS.map(([k, label]) => ({
            key: k,
            header: label,
            align: 'right' as const,
            hideOnMobile: true,
            sort: (r: Row) => Number(r[k]),
            cell: (r: Row) => <span className={Number(r[k]) === 0 ? 'text-zinc-700' : k === 'current' ? 'text-zinc-300' : k === 'd90plus' ? 'text-danger' : 'text-crimson-300'}>{Number(r[k]) === 0 ? '—' : formatMoney(r[k])}</span>,
          })),
          { key: 'total', header: t('Total'), align: 'right', sort: (r) => Number(r.total), cell: (r) => <span className="font-medium text-zinc-100">{formatMoney(r.total)}</span> },
        ]}
        mobile={{ title: (r) => r.party, subtitle: (r) => t('Overdue {formatMoney}', {
          formatMoney: formatMoney(Number(r.total) - Number(r.current))
        }), trailing: (r) => formatMoney(r.total) }}
        empty={{ title: ar ? t('Nothing outstanding') : t('No open bills') }}
      />
    </>
  );
}
