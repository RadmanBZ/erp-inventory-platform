'use client';

import { INVOICE_STATUS } from '@ledgr/shared';
import { useState } from 'react';
import { DocList } from '@/components/docs/doc-list';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Segmented } from '@/components/ui/segmented';
import { fmtDate, formatMoney } from '@/lib/format';

interface Row { id: string; number: string; status: string; issueDate: string; dueDate: string; total: string; balance: string; overdue: boolean; customer: { id: string; name: string }; salesOrder: { number: string } | null }

export default function InvoicesPage() {
  const [view, setView] = useState<'all' | 'overdue'>('all');
  return (
    <DocList<Row>
      eyebrow="Sales"
      title="Tax invoices"
      description="Oman VAT tax invoices with gap-free numbering. Download any invoice as a PDF."
      path="/invoices"
      statuses={INVOICE_STATUS}
      params={{ overdue: view === 'overdue' ? 'true' : undefined }}
      filters={<Segmented value={view} onChange={setView} options={[{ value: 'all', label: 'All' }, { value: 'overdue', label: 'Overdue' }]} />}
      searchPlaceholder="Search invoice or customer"
      href={(r) => `/invoices/${r.id}`}
      columns={[
        { key: 'n', header: 'Invoice', cell: (r) => <span className="font-mono text-xs">{r.number}</span>, sort: (r) => r.number },
        { key: 'c', header: 'Customer', cell: (r) => r.customer.name, sort: (r) => r.customer.name },
        { key: 'i', header: 'Issued', cell: (r) => fmtDate(r.issueDate), sort: (r) => r.issueDate, hideOnMobile: true },
        { key: 'd', header: 'Due', cell: (r) => <span className={r.overdue ? 'text-danger' : 'text-zinc-400'}>{fmtDate(r.dueDate)}</span>, sort: (r) => r.dueDate },
        { key: 's', header: 'Status', cell: (r) => (r.overdue ? <Badge tone="danger" dot>Overdue</Badge> : <StatusBadge status={r.status} />) },
        { key: 'b', header: 'Balance', align: 'right', cell: (r) => <span className={Number(r.balance) > 0 ? 'text-zinc-200' : 'text-zinc-600'}>{formatMoney(r.balance)}</span>, sort: (r) => Number(r.balance) },
        { key: 't', header: 'Total', align: 'right', cell: (r) => <span className="font-medium text-zinc-100">{formatMoney(r.total)}</span>, sort: (r) => Number(r.total) },
      ]}
      mobile={{ title: (r) => r.customer.name, subtitle: (r) => `${r.number} · due ${fmtDate(r.dueDate)}`, trailing: (r) => formatMoney(r.total), badge: (r) => (r.overdue ? <Badge tone="danger">Overdue</Badge> : <StatusBadge status={r.status} />) }}
    />
  );
}
