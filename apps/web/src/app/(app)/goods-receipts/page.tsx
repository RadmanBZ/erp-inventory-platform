'use client';
import { DocList } from '@/components/docs/doc-list';
import { fmtDateTime, fmtQty, formatMoney } from '@/lib/format';
import type { WarehouseRef } from '@/lib/types';
import { t } from '@/lib/i18n';

interface Row { id: string; number: string; createdAt: string; note: string | null; lineCount: number; units: string; value: string; warehouse?: WarehouseRef; purchaseOrder: { id: string; number: string; supplier: { name: string } } }

export default function GoodsReceiptsPage() {
  return (
    <DocList<Row>
      eyebrow={t('Purchasing')}
      title={t('Goods receipts')}
      description={t('What actually arrived, line by line, at landed cost.')}
      path="/goods-receipts"
      href={(r) => `/purchase-orders/${r.purchaseOrder.id}`}
      columns={[
        { key: 'n', header: t('Receipt'), cell: (r) => <span className="font-mono text-xs">{r.number}</span> },
        { key: 'po', header: t('Order'), cell: (r) => <span className="font-mono text-xs text-zinc-400">{r.purchaseOrder.number}</span> },
        { key: 's', header: t('Supplier'), cell: (r) => r.purchaseOrder.supplier.name },
        { key: 'w', header: t('Warehouse'), cell: (r) => r.warehouse?.code },
        { key: 'd', header: t('Received'), cell: (r) => <span className="text-zinc-400">{fmtDateTime(r.createdAt)}</span> },
        { key: 'u', header: t('Units'), align: 'right', cell: (r) => fmtQty(r.units) },
        { key: 'v', header: t('Value'), align: 'right', cell: (r) => <span className="font-medium text-zinc-100">{formatMoney(r.value)}</span> },
      ]}
      mobile={{ title: (r) => r.purchaseOrder.supplier.name, subtitle: (r) => t('{number} · {number2} · {fmtQty} units', {
        number: r.number,
        number2: r.purchaseOrder.number,
        fmtQty: fmtQty(r.units)
      }), trailing: (r) => formatMoney(r.value) }}
    />
  );
}
