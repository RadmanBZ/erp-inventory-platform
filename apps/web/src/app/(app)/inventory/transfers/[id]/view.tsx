'use client';

import { ArrowRight, PackageCheck, Truck, X } from 'lucide-react';
import { use, useState } from 'react';
import { StatusBadge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { DataTable } from '@/components/ui/data-table';
import { DetailHeader, DetailSkeleton, KeyValues, SectionTitle, Stepper } from '@/components/ui/detail';
import { ConfirmDialog } from '@/components/ui/sheet';
import { useAction } from '@/hooks/use-action';
import { useGet } from '@/hooks/use-list';
import { fmtDateTime, fmtQty, formatMoney } from '@/lib/format';
import { useSession } from '@/providers/session';
import type { TransferRow } from '../page';

interface Transfer extends TransferRow {
  lines: { id: string; productId: string; quantity: string; unitCost: string; batchCode: string | null; product?: { sku: string; name: string } }[];
}

const STEPS = ['Draft', 'In transit', 'Received'];

export default function TransferPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useSession();
  const [confirm, setConfirm] = useState<null | 'dispatch' | 'receive' | 'cancel'>(null);
  const { data: t, isLoading } = useGet<Transfer>(`/transfers/${id}`);
  const act = useAction((a: 'dispatch' | 'receive' | 'cancel') => ({ path: `/transfers/${id}/${a}` }), {
    success: 'Transfer updated',
    invalidate: ['/transfers', '/stock'],
    onSuccess: () => setConfirm(null),
  });
  if (isLoading || !t) return <DetailSkeleton />;
  const step = t.status === 'RECEIVED' ? 2 : t.status === 'IN_TRANSIT' ? 1 : 0;
  const write = can('inventory.write');

  return (
    <>
      <DetailHeader
        back={{ href: '/inventory/transfers', label: 'Transfers' }}
        eyebrow="Stock transfer"
        title={t.number}
        badge={<StatusBadge status={t.status} />}
        meta={<span className="inline-flex items-center gap-2">{t.from?.name}<ArrowRight className="size-3.5 text-crimson-400" />{t.to?.name}</span>}
        actions={
          write && (
            <>
              {t.status === 'DRAFT' && <button className="btn-ghost" onClick={() => setConfirm('cancel')}><X className="size-4" /> Cancel</button>}
              {t.status === 'DRAFT' && <button className="btn-primary" onClick={() => setConfirm('dispatch')}><Truck className="size-4" /> Dispatch</button>}
              {t.status === 'IN_TRANSIT' && <button className="btn-primary" onClick={() => setConfirm('receive')}><PackageCheck className="size-4" /> Receive</button>}
            </>
          )
        }
      />
      <Stepper steps={STEPS} current={step} cancelled={t.status === 'CANCELLED'} />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <SectionTitle>Items</SectionTitle>
          <DataTable
            rows={t.lines}
            rowKey={(l) => l.id}
            href={(l) => `/products/${l.productId}`}
            columns={[
              { key: 'p', header: 'Product', cell: (l) => <span><span className="block">{l.product?.name}</span><span className="block font-mono text-[11px] font-normal text-zinc-500">{l.product?.sku}{l.batchCode ? ` · ${l.batchCode}` : ''}</span></span> },
              { key: 'q', header: 'Qty', align: 'right', cell: (l) => fmtQty(l.quantity) },
              { key: 'c', header: 'Unit cost', align: 'right', cell: (l) => (Number(l.unitCost) ? formatMoney(l.unitCost) : '—') },
            ]}
            mobile={{ title: (l) => l.product?.name, subtitle: (l) => l.product?.sku, trailing: (l) => fmtQty(l.quantity) }}
          />
        </div>
        <Card className="h-fit p-5">
          <h3 className="text-sm font-semibold text-zinc-100">Timeline</h3>
          <KeyValues className="mt-2" items={[['Created', fmtDateTime(t.createdAt)], ['Dispatched', fmtDateTime(t.dispatchedAt)], ['Received', fmtDateTime(t.receivedAt)], ['Note', t.note]]} />
        </Card>
      </div>
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm === 'dispatch' ? 'Dispatch this transfer?' : confirm === 'receive' ? 'Receive this transfer?' : 'Cancel this transfer?'}
        body={confirm === 'dispatch' ? `Stock leaves ${t.from?.name} now and is held in transit.` : confirm === 'receive' ? `Stock is added to ${t.to?.name} at the cost it left with.` : 'The draft is closed. No stock moves.'}
        confirmLabel={confirm === 'cancel' ? 'Cancel transfer' : 'Confirm'}
        danger={confirm === 'cancel'}
        busy={act.isPending}
        onConfirm={() => confirm && act.mutate(confirm)}
      />
    </>
  );
}
