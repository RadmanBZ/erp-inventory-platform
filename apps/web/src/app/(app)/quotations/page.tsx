'use client';
import { QUOTATION_STATUS } from '@rayza/shared';
import { Plus } from 'lucide-react';
import Link from 'next/link';
import { DocList } from '@/components/docs/doc-list';
import { StatusBadge } from '@/components/ui/badge';
import { fmtDate, formatMoney } from '@/lib/format';
import { useSession } from '@/providers/session';
import { t, tr } from '@/lib/i18n';

interface Row { id: string; number: string; status: string; validUntil: string; total: string; createdAt: string; customer: { name: string }; salesOrderId: string | null }

export default function QuotationsPage() {
  const { can } = useSession();
  return (
    <DocList<Row>
      eyebrow={t('Sales')}
      title={t('Quotations')}
      description={t(
        'Price offers with customer price lists applied. Convert an accepted quote into an order in one click.'
      )}
      path="/quotations"
      statuses={QUOTATION_STATUS}
      actions={can('sales.write') && <Link href="/quotations/new" className="btn-primary"><Plus className="size-4" /> {t('New quotation')}</Link>}
      href={(r) => `/quotations/${r.id}`}
      columns={[
        { key: 'n', header: t('Number'), cell: (r) => <span className="font-mono text-xs">{r.number}</span> },
        { key: 'c', header: t('Customer'), cell: (r) => r.customer.name },
        { key: 'd', header: t('Created'), cell: (r) => fmtDate(r.createdAt) },
        { key: 'v', header: t('Valid until'), cell: (r) => <span className={new Date(r.validUntil) < new Date() && ['DRAFT', 'SENT'].includes(r.status) ? 'text-danger' : 'text-zinc-400'}>{fmtDate(r.validUntil)}</span> },
        { key: 's', header: t('Status'), cell: (r) => <StatusBadge status={tr(r.status)} /> },
        { key: 't', header: t('Total'), align: 'right', cell: (r) => <span className="font-medium text-zinc-100">{formatMoney(r.total)}</span> },
      ]}
      mobile={{ title: (r) => r.customer.name, subtitle: (r) => t('{number} · valid to {fmtDate}', {
        number: r.number,
        fmtDate: fmtDate(r.validUntil)
      }), trailing: (r) => formatMoney(r.total), badge: (r) => <StatusBadge status={tr(r.status)} /> }}
    />
  );
}
