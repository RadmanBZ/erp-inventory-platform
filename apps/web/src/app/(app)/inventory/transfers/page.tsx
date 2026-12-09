'use client';
import { TRANSFER_STATUS } from '@rayza/shared';
import { ArrowRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { DocList } from '@/components/docs/doc-list';
import { StatusBadge } from '@/components/ui/badge';
import { fmtDate } from '@/lib/format';
import type { WarehouseRef } from '@/lib/types';
import { useSession } from '@/providers/session';
import { t, tr } from '@/lib/i18n';

export interface TransferRow {
  id: string;
  number: string;
  status: string;
  note: string | null;
  createdAt: string;
  dispatchedAt: string | null;
  receivedAt: string | null;
  from?: WarehouseRef;
  to?: WarehouseRef;
  _count: { lines: number };
}

export default function TransfersPage() {
  const { can } = useSession();
  return (
    <DocList<TransferRow>
      eyebrow={t('Inventory')}
      title={t('Transfers')}
      description={t(
        'Move stock between warehouses. Goods leave on dispatch and arrive on receipt, so in-transit stock is never double counted.'
      )}
      path="/transfers"
      statuses={TRANSFER_STATUS}
      searchPlaceholder={t('Search transfer number')}
      actions={can('inventory.write') && <Link href="/inventory/transfers/new" className="btn-primary"><Plus className="size-4" /> {t('New transfer')}</Link>}
      href={(r) => `/inventory/transfers/${r.id}`}
      empty={{ title: t('No transfers yet'), hint: t('Rebalance stock between branches with a transfer.') }}
      columns={[
        { key: 'n', header: t('Number'), cell: (r) => <span className="font-mono text-xs">{r.number}</span> },
        { key: 'r', header: t('Route'), cell: (r) => <span className="inline-flex items-center gap-2">{r.from?.code}<ArrowRight className='size-3.5 text-crimson-400 rtl:-scale-x-100' />{r.to?.code}</span> },
        { key: 'l', header: t('Lines'), align: 'right', cell: (r) => r._count.lines },
        { key: 'd', header: t('Created'), cell: (r) => fmtDate(r.createdAt) },
        { key: 's', header: t('Status'), cell: (r) => <StatusBadge status={tr(r.status)} /> },
      ]}
      mobile={{ title: (r) => r.number, subtitle: (r) => t('{name} → {name2} · {lines} lines', {
        name: r.from?.name,
        name2: r.to?.name,
        lines: r._count.lines
      }), badge: (r) => <StatusBadge status={tr(r.status)} /> }}
    />
  );
}
