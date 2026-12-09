'use client';
import { PURCHASE_ORDER_STATUS } from '@rayza/shared';
import { Plus } from 'lucide-react';
import Link from 'next/link';
import { DocList } from '@/components/docs/doc-list';
import { StatusBadge } from '@/components/ui/badge';
import { fmtDate, formatMoney } from '@/lib/format';
import { useSession } from '@/providers/session';
import { t, tr } from '@/lib/i18n';

interface Row { id: string; number: string; status: string; orderDate: string; expectedDate: string | null; total: string; supplier: { id: string; name: string }; _count: { lines: number } }

export default function PurchaseOrdersPage() {
  const { can } = useSession();
  return (
    <DocList<Row>
      eyebrow={t('Purchasing')}
      title={t('Purchase orders')}
      description={t(
        'Draft, approve, receive and bill. Received goods update average cost the moment they land.'
      )}
      path="/purchase-orders"
      statuses={PURCHASE_ORDER_STATUS}
      actions={can('purchasing.write') && <Link href="/purchase-orders/new" className="btn-primary"><Plus className="size-4" /> {t('New order')}</Link>}
      href={(r) => `/purchase-orders/${r.id}`}
      empty={{ title: t('No purchase orders'), hint: t('Raise one when stock runs low.') }}
      columns={[
        { key: 'n', header: t('Number'), cell: (r) => <span className="font-mono text-xs">{r.number}</span>, sort: (r) => r.number },
        { key: 's', header: t('Supplier'), cell: (r) => r.supplier.name, sort: (r) => r.supplier.name },
        { key: 'd', header: t('Ordered'), cell: (r) => fmtDate(r.orderDate), sort: (r) => r.orderDate },
        { key: 'e', header: t('Expected'), cell: (r) => <span className="text-zinc-400">{fmtDate(r.expectedDate)}</span>, hideOnMobile: true },
        { key: 'st', header: t('Status'), cell: (r) => <StatusBadge status={tr(r.status)} /> },
        { key: 't', header: t('Total'), align: 'right', cell: (r) => <span className="font-medium text-zinc-100">{formatMoney(r.total)}</span>, sort: (r) => Number(r.total) },
      ]}
      mobile={{ title: (r) => r.supplier.name, subtitle: (r) => `${r.number} · ${fmtDate(r.orderDate)}`, trailing: (r) => formatMoney(r.total), badge: (r) => <StatusBadge status={tr(r.status)} /> }}
    />
  );
}
