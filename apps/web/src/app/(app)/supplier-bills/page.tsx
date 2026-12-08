'use client';

import { BILL_STATUS } from '@rayza/shared';
import { DocList } from '@/components/docs/doc-list';
import { StatusBadge } from '@/components/ui/badge';
import { fmtDate, formatMoney } from '@/lib/format';

interface Row { id: string; number: string; supplierReference: string; status: string; issueDate: string; dueDate: string; total: string; amountPaid: string; supplier: { name: string }; purchaseOrder: { id: string; number: string } | null }

export default function SupplierBillsPage() {
  return (
    <DocList<Row>
      eyebrow="Purchasing"
      title="Supplier bills"
      description="Accounts payable source documents. Input VAT here flows into the VAT return."
      path="/supplier-bills"
      statuses={BILL_STATUS}
      searchPlaceholder="Search bill, reference or supplier"
      href={(r) => (r.purchaseOrder ? `/purchase-orders/${r.purchaseOrder.id}` : undefined)}
      columns={[
        { key: 'n', header: 'Bill', cell: (r) => <span className="font-mono text-xs">{r.number}</span> },
        { key: 'r', header: 'Their ref', cell: (r) => <span className="font-mono text-xs text-zinc-400">{r.supplierReference}</span> },
        { key: 's', header: 'Supplier', cell: (r) => r.supplier.name },
        { key: 'd', header: 'Due', cell: (r) => <span className={new Date(r.dueDate) < new Date() && r.status !== 'PAID' ? 'text-danger' : ''}>{fmtDate(r.dueDate)}</span> },
        { key: 'st', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
        { key: 'o', header: 'Outstanding', align: 'right', cell: (r) => <span className="text-zinc-400">{formatMoney(Number(r.total) - Number(r.amountPaid))}</span> },
        { key: 't', header: 'Total', align: 'right', cell: (r) => <span className="font-medium text-zinc-100">{formatMoney(r.total)}</span> },
      ]}
      mobile={{ title: (r) => r.supplier.name, subtitle: (r) => `${r.number} · due ${fmtDate(r.dueDate)}`, trailing: (r) => formatMoney(r.total), badge: (r) => <StatusBadge status={r.status} /> }}
    />
  );
}
