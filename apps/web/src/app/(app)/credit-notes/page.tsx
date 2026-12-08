'use client';

import { DocList } from '@/components/docs/doc-list';
import { fmtDate, formatMoney } from '@/lib/format';

interface Row { id: string; number: string; reason: string; issueDate: string; total: string; restockWarehouseId: string | null; invoice: { id: string; number: string; customer: { name: string } }; _count: { lines: number } }

export default function CreditNotesPage() {
  return (
    <DocList<Row>
      eyebrow="Sales"
      title="Credit notes"
      description="Returns and corrections against issued invoices. Output VAT is reversed in the VAT return."
      path="/credit-notes"
      href={(r) => `/invoices/${r.invoice.id}`}
      columns={[
        { key: 'n', header: 'Credit note', cell: (r) => <span className="font-mono text-xs">{r.number}</span> },
        { key: 'i', header: 'Invoice', cell: (r) => <span className="font-mono text-xs text-zinc-400">{r.invoice.number}</span> },
        { key: 'c', header: 'Customer', cell: (r) => r.invoice.customer.name },
        { key: 'r', header: 'Reason', cell: (r) => <span className="text-zinc-400">{r.reason}</span> },
        { key: 'd', header: 'Date', cell: (r) => fmtDate(r.issueDate) },
        { key: 't', header: 'Total', align: 'right', cell: (r) => <span className="font-medium text-crimson-300">−{formatMoney(r.total)}</span> },
      ]}
      mobile={{ title: (r) => r.invoice.customer.name, subtitle: (r) => `${r.number} · ${r.reason}`, trailing: (r) => `−${formatMoney(r.total)}` }}
    />
  );
}
