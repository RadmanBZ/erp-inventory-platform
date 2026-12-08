'use client';

import { TRANSFER_STATUS } from '@rayza/shared';
import { ArrowRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { DocList } from '@/components/docs/doc-list';
import { StatusBadge } from '@/components/ui/badge';
import { fmtDate } from '@/lib/format';
import type { WarehouseRef } from '@/lib/types';
import { useSession } from '@/providers/session';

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
      eyebrow="Inventory"
      title="Transfers"
      description="Move stock between warehouses. Goods leave on dispatch and arrive on receipt, so in-transit stock is never double counted."
      path="/transfers"
      statuses={TRANSFER_STATUS}
      searchPlaceholder="Search transfer number"
      actions={can('inventory.write') && <Link href="/inventory/transfers/new" className="btn-primary"><Plus className="size-4" /> New transfer</Link>}
      href={(r) => `/inventory/transfers/${r.id}`}
      empty={{ title: 'No transfers yet', hint: 'Rebalance stock between branches with a transfer.' }}
      columns={[
        { key: 'n', header: 'Number', cell: (r) => <span className="font-mono text-xs">{r.number}</span> },
        { key: 'r', header: 'Route', cell: (r) => <span className="inline-flex items-center gap-2">{r.from?.code}<ArrowRight className="size-3.5 text-crimson-400" />{r.to?.code}</span> },
        { key: 'l', header: 'Lines', align: 'right', cell: (r) => r._count.lines },
        { key: 'd', header: 'Created', cell: (r) => fmtDate(r.createdAt) },
        { key: 's', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
      ]}
      mobile={{ title: (r) => r.number, subtitle: (r) => `${r.from?.name} → ${r.to?.name} · ${r._count.lines} lines`, badge: (r) => <StatusBadge status={r.status} /> }}
    />
  );
}
