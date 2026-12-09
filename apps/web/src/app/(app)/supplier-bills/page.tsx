'use client';
import { BILL_STATUS } from '@rayza/shared';
import { DocList } from '@/components/docs/doc-list';
import { StatusBadge } from '@/components/ui/badge';
import { fmtDate, formatMoney } from '@/lib/format';
import { t, tr } from '@/lib/i18n';

interface Row { id: string; number: string; supplierReference: string; status: string; issueDate: string; dueDate: string; total: string; amountPaid: string; supplier: { name: string }; purchaseOrder: { id: string; number: string } | null }

export default function SupplierBillsPage() {
  return (
    <DocList<Row>
      eyebrow={t('Purchasing')}
      title={t('Supplier bills')}
      description={t(
        'Accounts payable source documents. Input VAT here flows into the VAT return.'
      )}
      path="/supplier-bills"
      statuses={BILL_STATUS}
      searchPlaceholder={t('Search bill, reference or supplier')}
      href={(r) => (r.purchaseOrder ? `/purchase-orders/${r.purchaseOrder.id}` : undefined)}
      columns={[
        { key: 'n', header: t('Bill'), cell: (r) => <span className="font-mono text-xs">{r.number}</span> },
        { key: 'r', header: t('Their ref'), cell: (r) => <span className="font-mono text-xs text-zinc-400">{r.supplierReference}</span> },
        { key: 's', header: t('Supplier'), cell: (r) => r.supplier.name },
        { key: 'd', header: t('Due'), cell: (r) => <span className={new Date(r.dueDate) < new Date() && r.status !== 'PAID' ? 'text-danger' : ''}>{fmtDate(r.dueDate)}</span> },
        { key: 'st', header: t('Status'), cell: (r) => <StatusBadge status={tr(r.status)} /> },
        { key: 'o', header: t('Outstanding'), align: 'right', cell: (r) => <span className="text-zinc-400">{formatMoney(Number(r.total) - Number(r.amountPaid))}</span> },
        { key: 't', header: t('Total'), align: 'right', cell: (r) => <span className="font-medium text-zinc-100">{formatMoney(r.total)}</span> },
      ]}
      mobile={{ title: (r) => r.supplier.name, subtitle: (r) => t('{number} · due {fmtDate}', {
        number: r.number,
        fmtDate: fmtDate(r.dueDate)
      }), trailing: (r) => formatMoney(r.total), badge: (r) => <StatusBadge status={tr(r.status)} /> }}
    />
  );
}
