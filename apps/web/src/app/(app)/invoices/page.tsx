'use client';
import { INVOICE_STATUS } from '@rayza/shared';
import { useState } from 'react';
import { DocList } from '@/components/docs/doc-list';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Segmented } from '@/components/ui/segmented';
import { fmtDate, formatMoney } from '@/lib/format';
import { t, tr } from '@/lib/i18n';

interface Row { id: string; number: string; status: string; issueDate: string; dueDate: string; total: string; balance: string; overdue: boolean; customer: { id: string; name: string }; salesOrder: { number: string } | null }

export default function InvoicesPage() {
  const [view, setView] = useState<'all' | 'overdue'>('all');
  return (
    <DocList<Row>
      eyebrow={t('Sales')}
      title={t('Tax invoices')}
      description={t(
        'Oman VAT tax invoices with gap-free numbering. Download any invoice as a PDF.'
      )}
      path="/invoices"
      statuses={INVOICE_STATUS}
      params={{ overdue: view === 'overdue' ? 'true' : undefined }}
      filters={<Segmented value={view} onChange={setView} options={[{ value: 'all', label: t('All') }, { value: 'overdue', label: t('Overdue') }]} />}
      searchPlaceholder={t('Search invoice or customer')}
      href={(r) => `/invoices/${r.id}`}
      columns={[
        { key: 'n', header: t('Invoice'), cell: (r) => <span className="font-mono text-xs">{r.number}</span>, sort: (r) => r.number },
        { key: 'c', header: t('Customer'), cell: (r) => r.customer.name, sort: (r) => r.customer.name },
        { key: 'i', header: t('Issued'), cell: (r) => fmtDate(r.issueDate), sort: (r) => r.issueDate, hideOnMobile: true },
        { key: 'd', header: t('Due'), cell: (r) => <span className={r.overdue ? 'text-danger' : 'text-zinc-400'}>{fmtDate(r.dueDate)}</span>, sort: (r) => r.dueDate },
        { key: 's', header: t('Status'), cell: (r) => (r.overdue ? <Badge tone="danger" dot>{t('Overdue')}</Badge> : <StatusBadge status={tr(r.status)} />) },
        { key: 'b', header: t('Balance'), align: 'right', cell: (r) => <span className={Number(r.balance) > 0 ? 'text-zinc-200' : 'text-zinc-600'}>{formatMoney(r.balance)}</span>, sort: (r) => Number(r.balance) },
        { key: 't', header: t('Total'), align: 'right', cell: (r) => <span className="font-medium text-zinc-100">{formatMoney(r.total)}</span>, sort: (r) => Number(r.total) },
      ]}
      mobile={{ title: (r) => r.customer.name, subtitle: (r) => t('{number} · due {fmtDate}', {
        number: r.number,
        fmtDate: fmtDate(r.dueDate)
      }), trailing: (r) => formatMoney(r.total), badge: (r) => (r.overdue ? <Badge tone="danger">{t('Overdue')}</Badge> : <StatusBadge status={tr(r.status)} />) }}
    />
  );
}
