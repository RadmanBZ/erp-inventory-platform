'use client';
import { CheckCircle2, CircleDashed, PlugZap, RefreshCw, RotateCcw, XCircle } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { SectionTitle } from '@/components/ui/detail';
import { DataTable } from '@/components/ui/data-table';
import { PageHeader } from '@/components/ui/page-header';
import { StatCard, StatGrid } from '@/components/ui/stat';
import { useAction } from '@/hooks/use-action';
import { useGet } from '@/hooks/use-list';
import { fmtDateTime } from '@/lib/format';
import { t, tr } from '@/lib/i18n';

interface Outbox {
  enabled: boolean;
  target: string | null;
  counts: Partial<Record<'PENDING' | 'SENT' | 'FAILED', number>>;
  recent: { id: string; topic: string; aggregateId: string; payload: { ref?: string; status?: string; total?: string }; status: string; attempts: number; lastError: string | null; createdAt: string; sentAt: string | null }[];
}

export default function IntegrationsPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useGet<Outbox>('/integrations/outbox');
  const flush = useAction<void, { processed: number }>(() => ({ path: '/integrations/outbox/flush' }), { success: (r) => t('Processed {processed} event(s)', {
    processed: r.processed
  }), invalidate: ['/integrations'] });
  const retry = useAction((id: string) => ({ path: `/integrations/outbox/${id}/retry` }), { success: t('Queued for retry'), invalidate: ['/integrations'] });

  return (
    <>
      <PageHeader
        eyebrow={t('Administration')}
        title={t('Integrations')}
        description={t(
          'Order changes are written to a transactional outbox in the same database transaction, then delivered to the CRM with retries and exponential backoff. Nothing is lost if the CRM is down.'
        )}
        actions={<button className="btn-ghost" onClick={() => qc.invalidateQueries({ queryKey: ['/integrations/outbox'] })}><RefreshCw className="size-4" /> {t('Refresh')}</button>}
      />
      <Card className="surface-hero mb-6 flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <span className="grid size-12 place-items-center rounded-xl bg-crimson-600/15 ring-1 ring-crimson-500/30"><PlugZap className="size-6 text-crimson-300" /></span>
          <div>
            <p className="text-sm font-semibold text-white">{t('CRM order sync')} <Badge tone={data?.enabled ? 'success' : 'neutral'} dot className="ms-2">{data?.enabled ? t('Connected') : t('Not configured')}</Badge></p>
            <p className="mt-1 text-xs text-zinc-400">{data?.target ? t('PUT {target}/crm/orders', {
              target: data.target
            }) : t(
              'Set CRM_BASE_URL and CRM_API_TOKEN on the API to enable delivery. Events still queue.'
            )}</p>
          </div>
        </div>
        <button className="btn-primary" disabled={!data?.enabled || flush.isPending} onClick={() => flush.mutate()}>{flush.isPending ? t('Delivering…') : t('Deliver now')}</button>
      </Card>
      <StatGrid>
        <StatCard i={0} icon={CircleDashed} label={t('Pending')} value={data?.counts.PENDING ?? 0} />
        <StatCard i={1} icon={CheckCircle2} label={t('Delivered')} value={data?.counts.SENT ?? 0} tone="success" />
        <StatCard i={2} icon={XCircle} label={t('Failed')} value={data?.counts.FAILED ?? 0} tone={data?.counts.FAILED ? 'danger' : 'neutral'} hint={t('After max attempts')} />
        <StatCard i={3} label={t('Topic')} value="crm.order.upsert" hint={t('Idempotent by order ref')} />
      </StatGrid>
      <SectionTitle>{t('Recent events')}</SectionTitle>
      <div>
        <DataTable
          rows={data?.recent}
          loading={isLoading}
          rowKey={(r) => r.id}
          empty={{ title: t('No events yet'), hint: t('Confirm a sales order to emit one.') }}
          columns={[
            { key: 'ref', header: t('Order'), cell: (r) => <span className="font-mono text-xs">{r.payload.ref ?? r.aggregateId.slice(0, 8)}</span> },
            { key: 'st', header: t('Order status'), cell: (r) => (r.payload.status ? <StatusBadge status={tr(r.payload.status)} /> : '—') },
            { key: 'c', header: t('Queued'), cell: (r) => <span className="text-zinc-400">{fmtDateTime(r.createdAt)}</span> },
            { key: 'a', header: t('Attempts'), align: 'right', cell: (r) => r.attempts },
            { key: 'e', header: t('Last error'), cell: (r) => <span className="line-clamp-1 max-w-64 text-xs text-danger/80">{r.lastError ?? ''}</span>, hideOnMobile: true },
            { key: 's', header: t('Delivery'), cell: (r) => <StatusBadge status={r.status === 'SENT' ? 'DELIVERED' : r.status} /> },
            { key: 'r', header: '', align: 'right', cell: (r) => (r.status === 'FAILED' ? <button className="btn-ghost h-7 px-2 text-xs" onClick={(e) => { e.stopPropagation(); retry.mutate(r.id); }}><RotateCcw className="size-3" /> {t('Retry')}</button> : null) },
          ]}
          mobile={{ title: (r) => r.payload.ref ?? r.aggregateId, subtitle: (r) => t('{fmtDateTime} · {attempts} attempts', {
            fmtDateTime: fmtDateTime(r.createdAt),
            attempts: r.attempts
          }), badge: (r) => <StatusBadge status={r.status === 'SENT' ? 'DELIVERED' : r.status} /> }}
        />
      </div>
    </>
  );
}
