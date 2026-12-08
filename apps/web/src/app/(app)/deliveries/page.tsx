'use client';

import { DocList } from '@/components/docs/doc-list';
import { fmtDateTime, fmtQty } from '@/lib/format';
import type { WarehouseRef } from '@/lib/types';

interface Row { id: string; number: string; createdAt: string; note: string | null; lineCount: number; units: string; warehouse?: WarehouseRef; salesOrder: { id: string; number: string; customer: { name: string } } }

export default function DeliveriesPage() {
  return (
    <DocList<Row>
      eyebrow="Sales"
      title="Deliveries"
      description="Every shipment that left a warehouse, with the order it fulfilled."
      path="/deliveries"
      href={(r) => `/sales-orders/${r.salesOrder.id}`}
      columns={[
        { key: 'n', header: 'Delivery', cell: (r) => <span className="font-mono text-xs">{r.number}</span> },
        { key: 'o', header: 'Order', cell: (r) => <span className="font-mono text-xs text-zinc-400">{r.salesOrder.number}</span> },
        { key: 'c', header: 'Customer', cell: (r) => r.salesOrder.customer.name },
        { key: 'w', header: 'From', cell: (r) => r.warehouse?.code },
        { key: 'd', header: 'Shipped', cell: (r) => <span className="text-zinc-400">{fmtDateTime(r.createdAt)}</span> },
        { key: 'l', header: 'Lines', align: 'right', cell: (r) => r.lineCount },
        { key: 'u', header: 'Units', align: 'right', cell: (r) => <span className="font-medium text-zinc-100">{fmtQty(r.units)}</span> },
      ]}
      mobile={{ title: (r) => r.salesOrder.customer.name, subtitle: (r) => `${r.number} · ${r.salesOrder.number} · ${r.warehouse?.code}`, trailing: (r) => `${fmtQty(r.units)} u` }}
    />
  );
}
