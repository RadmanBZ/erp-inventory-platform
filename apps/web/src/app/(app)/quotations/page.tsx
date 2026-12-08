'use client';

import { QUOTATION_STATUS } from '@ledgr/shared';
import { Plus } from 'lucide-react';
import Link from 'next/link';
import { DocList } from '@/components/docs/doc-list';
import { StatusBadge } from '@/components/ui/badge';
import { fmtDate, formatMoney } from '@/lib/format';
import { useSession } from '@/providers/session';

interface Row { id: string; number: string; status: string; validUntil: string; total: string; createdAt: string; customer: { name: string }; salesOrderId: string | null }

export default function QuotationsPage() {
  const { can } = useSession();
  return (
    <DocList<Row>
      eyebrow="Sales"
      title="Quotations"
      description="Price offers with customer price lists applied. Convert an accepted quote into an order in one click."
      path="/quotations"
      statuses={QUOTATION_STATUS}
      actions={can('sales.write') && <Link href="/quotations/new" className="btn-primary"><Plus className="size-4" /> New quotation</Link>}
      href={(r) => `/quotations/${r.id}`}
      columns={[
        { key: 'n', header: 'Number', cell: (r) => <span className="font-mono text-xs">{r.number}</span> },
        { key: 'c', header: 'Customer', cell: (r) => r.customer.name },
        { key: 'd', header: 'Created', cell: (r) => fmtDate(r.createdAt) },
        { key: 'v', header: 'Valid until', cell: (r) => <span className={new Date(r.validUntil) < new Date() && ['DRAFT', 'SENT'].includes(r.status) ? 'text-danger' : 'text-zinc-400'}>{fmtDate(r.validUntil)}</span> },
        { key: 's', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
        { key: 't', header: 'Total', align: 'right', cell: (r) => <span className="font-medium text-zinc-100">{formatMoney(r.total)}</span> },
      ]}
      mobile={{ title: (r) => r.customer.name, subtitle: (r) => `${r.number} · valid to ${fmtDate(r.validUntil)}`, trailing: (r) => formatMoney(r.total), badge: (r) => <StatusBadge status={r.status} /> }}
    />
  );
}
