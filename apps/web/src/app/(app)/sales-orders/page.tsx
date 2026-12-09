'use client';
import { SALES_ORDER_STATUS } from '@rayza/shared';
import { Plus } from 'lucide-react';
import Link from 'next/link';
import { DocList } from '@/components/docs/doc-list';
import { StatusBadge } from '@/components/ui/badge';
import { fmtDate, formatMoney } from '@/lib/format';
import { useSession } from '@/providers/session';
import { t, tr } from '@/lib/i18n';

interface Row { id: string; number: string; status: string; orderDate: string; requestedDate: string | null; total: string; customer: { id: string; name: string }; _count: { lines: number } }

export default function SalesOrdersPage() {
  const { can } = useSession();
  return (
    <DocList<Row>
      eyebrow={t('Sales')}
      title={t('Sales orders')}
      description={t(
        'Confirming reserves stock and checks the credit limit. Deliver in parts, then invoice what shipped.'
      )}
      path="/sales-orders"
      statuses={SALES_ORDER_STATUS}
      actions={can('sales.write') && <Link href="/sales-orders/new" className="btn-primary"><Plus className="size-4" /> {t('New order')}</Link>}
      href={(r) => `/sales-orders/${r.id}`}
      columns={[
        { key: 'n', header: t('Number'), cell: (r) => <span className="font-mono text-xs">{r.number}</span>, sort: (r) => r.number },
        { key: 'c', header: t('Customer'), cell: (r) => r.customer.name, sort: (r) => r.customer.name },
        { key: 'd', header: t('Ordered'), cell: (r) => fmtDate(r.orderDate), sort: (r) => r.orderDate },
        { key: 'l', header: t('Lines'), align: 'right', cell: (r) => r._count.lines, hideOnMobile: true },
        { key: 's', header: t('Status'), cell: (r) => <StatusBadge status={tr(r.status)} /> },
        { key: 't', header: t('Total'), align: 'right', cell: (r) => <span className="font-medium text-zinc-100">{formatMoney(r.total)}</span>, sort: (r) => Number(r.total) },
      ]}
      mobile={{ title: (r) => r.customer.name, subtitle: (r) => `${r.number} · ${fmtDate(r.orderDate)}`, trailing: (r) => formatMoney(r.total), badge: (r) => <StatusBadge status={tr(r.status)} /> }}
    />
  );
}
