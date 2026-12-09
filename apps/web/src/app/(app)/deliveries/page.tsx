'use client';
import { DocList } from '@/components/docs/doc-list';
import { fmtDateTime, fmtQty } from '@/lib/format';
import type { WarehouseRef } from '@/lib/types';
import { t } from '@/lib/i18n';

interface Row { id: string; number: string; createdAt: string; note: string | null; lineCount: number; units: string; warehouse?: WarehouseRef; salesOrder: { id: string; number: string; customer: { name: string } } }

export default function DeliveriesPage() {
  return (
    <DocList<Row>
      eyebrow={t('Sales')}
      title={t('Deliveries')}
      description={t('Every shipment that left a warehouse, with the order it fulfilled.')}
      path="/deliveries"
      href={(r) => `/sales-orders/${r.salesOrder.id}`}
      columns={[
        { key: 'n', header: t('Delivery'), cell: (r) => <span className="font-mono text-xs">{r.number}</span> },
        { key: 'o', header: t('Order'), cell: (r) => <span className="font-mono text-xs text-zinc-400">{r.salesOrder.number}</span> },
        { key: 'c', header: t('Customer'), cell: (r) => r.salesOrder.customer.name },
        { key: 'w', header: t('From'), cell: (r) => r.warehouse?.code },
        { key: 'd', header: t('Shipped'), cell: (r) => <span className="text-zinc-400">{fmtDateTime(r.createdAt)}</span> },
        { key: 'l', header: t('Lines'), align: 'right', cell: (r) => r.lineCount },
        { key: 'u', header: t('Units'), align: 'right', cell: (r) => <span className="font-medium text-zinc-100">{fmtQty(r.units)}</span> },
      ]}
      mobile={{ title: (r) => r.salesOrder.customer.name, subtitle: (r) => `${r.number} · ${r.salesOrder.number} · ${r.warehouse?.code}`, trailing: (r) => t('{qty} u', { qty: fmtQty(r.units) }) }}
    />
  );
}
