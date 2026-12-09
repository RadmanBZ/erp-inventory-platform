'use client';

import { BadgeCheck, FileText, PackageCheck, X } from 'lucide-react';
import { use, useState } from 'react';
import { PricedLines, Related, Totals } from '@/components/docs/doc-parts';
import { StatusBadge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { DetailHeader, DetailSkeleton, KeyValues, SectionTitle, Stepper } from '@/components/ui/detail';
import { Field, Input } from '@/components/ui/form';
import { ConfirmDialog, Sheet } from '@/components/ui/sheet';
import { useAction } from '@/hooks/use-action';
import { useGet } from '@/hooks/use-list';
import { ApiError } from '@/lib/api';
import { fmtDate, fmtQty, formatMoney } from '@/lib/format';
import type { DocRef, PurchaseOrder } from '@/lib/types';
import { useSession } from '@/providers/session';

const STEPS = ['Draft', 'Approved', 'Receiving', 'Received'];
const STEP: Record<string, number> = { DRAFT: 0, APPROVED: 1, PARTIALLY_RECEIVED: 2, RECEIVED: 3, CANCELLED: 0 };

export default function PurchaseOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useSession();
  const [sheet, setSheet] = useState<null | 'receive' | 'bill' | 'approve' | 'cancel'>(null);
  const { data: po, isLoading } = useGet<PurchaseOrder>(`/purchase-orders/${id}`);
  const act = useAction((a: 'approve' | 'cancel') => ({ path: `/purchase-orders/${id}/${a}` }), {
    success: 'Purchase order updated',
    invalidate: ['/purchase-orders'],
    onSuccess: () => setSheet(null),
  });
  if (isLoading || !po) return <DetailSkeleton />;
  const open = ['APPROVED', 'PARTIALLY_RECEIVED'].includes(po.status);
  const billed = po.bills.reduce((s, b) => s + Number(b.total), 0);
  const received = po.lines.reduce((s, l) => s + Number(l.receivedQty) * Number(l.unitPrice), 0);
  const canBill = ['PARTIALLY_RECEIVED', 'RECEIVED'].includes(po.status) && received > billed + 0.0005;

  return (
    <>
      <DetailHeader
        back={{ href: '/purchase-orders', label: 'Purchase orders' }}
        eyebrow="Purchase order"
        title={po.number}
        badge={<StatusBadge status={po.status} />}
        meta={<><a href={`/suppliers`} className="hover:text-crimson-300">{po.supplier.name}</a><span>Ordered {fmtDate(po.orderDate)}</span>{po.warehouse && <span>Into {po.warehouse.name}</span>}</>}
        actions={
          <>
            {po.status === 'DRAFT' && can('purchasing.write') && <button className="btn-ghost" onClick={() => setSheet('cancel')}><X className="size-4" /> Cancel</button>}
            {po.status === 'DRAFT' && can('purchasing.approve') && <button className="btn-primary" onClick={() => setSheet('approve')}><BadgeCheck className="size-4" /> Approve</button>}
            {open && can('purchasing.write') && <button className="btn-primary" onClick={() => setSheet('receive')}><PackageCheck className="size-4" /> Receive goods</button>}
            {canBill && can('purchasing.write') && <button className="btn-ghost" onClick={() => setSheet('bill')}><FileText className="size-4" /> Record bill</button>}
          </>
        }
      />
      <Stepper steps={STEPS} current={STEP[po.status] ?? 0} cancelled={po.status === 'CANCELLED'} />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <SectionTitle>Lines</SectionTitle>
          <PricedLines lines={po.lines} progress={[{ header: 'Received', value: (l) => l.receivedQty }]} />
          {po.notes && <Card className="p-5 text-sm text-zinc-400">{po.notes}</Card>}
        </div>
        <div className="space-y-4">
          <Totals subtotal={po.subtotal} vat={po.vatTotal} total={po.total} extra={[['Billed', formatMoney(billed)]]} />
          <Card className="p-5">
            <KeyValues items={[['Expected', fmtDate(po.expectedDate)], ['Approved', fmtDate(po.approvedAt)], ['Supplier terms', `Net ${po.supplier.paymentTermsDays} days`]]} />
          </Card>
          <Related title="Goods receipts" items={po.receipts.map((r) => ({ id: r.id, label: r.number, meta: `${fmtDate(r.createdAt)} · ${fmtQty(r.lines.reduce((s, l) => s + Number(l.quantity), 0))} units` }))} />
          <Related title="Supplier bills" items={po.bills.map((b) => ({ id: b.id, label: b.number, meta: `Ref ${b.supplierReference}`, trailing: <span className="text-right text-xs"><span className="block tabular-nums text-zinc-200">{formatMoney(b.total)}</span><StatusBadge status={b.status} /></span> }))} />
        </div>
      </div>
      <ReceiveSheet po={po} open={sheet === 'receive'} onOpenChange={(o) => setSheet(o ? 'receive' : null)} />
      <BillSheet po={po} open={sheet === 'bill'} onOpenChange={(o) => setSheet(o ? 'bill' : null)} />
      <ConfirmDialog
        open={sheet === 'approve' || sheet === 'cancel'}
        onOpenChange={(o) => !o && setSheet(null)}
        title={sheet === 'approve' ? `Approve ${po.number}?` : `Cancel ${po.number}?`}
        body={sheet === 'approve' ? `Commits ${formatMoney(po.total)} with ${po.supplier.name}. Goods can be received after approval.` : 'The draft is closed and can no longer be approved.'}
        confirmLabel={sheet === 'approve' ? 'Approve' : 'Cancel order'}
        danger={sheet === 'cancel'}
        busy={act.isPending}
        onConfirm={() => (sheet === 'approve' || sheet === 'cancel') && act.mutate(sheet)}
      />
    </>
  );
}

function ReceiveSheet({ po, open, onOpenChange }: { po: PurchaseOrder; open: boolean; onOpenChange: (o: boolean) => void }) {
  const remaining = po.lines.map((l) => ({ l, left: Math.max(0, Number(l.quantity) - Number(l.receivedQty)) })).filter((x) => x.left > 0);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [batch, setBatch] = useState<Record<string, { code: string; expiry: string }>>({});
  const save = useAction<unknown, DocRef>((body) => ({ path: '/goods-receipts', body }), {
    success: (r) => `Receipt ${r.number} posted to stock`,
    invalidate: ['/purchase-orders', '/goods-receipts', '/stock'],
    onSuccess: () => onOpenChange(false),
  });
  const lines = remaining
    .map(({ l, left }) => ({ purchaseOrderLineId: l.id, quantity: qty[l.id] ?? String(left), batchCode: batch[l.id]?.code || null, expiryDate: batch[l.id]?.expiry || null }))
    .filter((x) => Number(x.quantity) > 0);
  const err = save.error instanceof ApiError ? save.error.message : null;
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      wide
      title="Receive goods"
      description={`Into ${po.warehouse?.name ?? 'the order warehouse'}. Quantities default to everything outstanding.`}
      footer={
        <>
          <button className="btn-ghost" onClick={() => onOpenChange(false)}>Cancel</button>
          <button className="btn-primary" disabled={!lines.length || save.isPending} onClick={() => save.mutate({ purchaseOrderId: po.id, lines })}>{save.isPending ? 'Posting…' : `Receive ${lines.length} line(s)`}</button>
        </>
      }
    >
      <ul className="space-y-3">
        {remaining.map(({ l, left }) => (
          <li key={l.id} className="rounded-xl bg-white/[0.02] p-3 ring-1 ring-white/[0.05]">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm text-zinc-100">{l.product.name}</p>
                <p className="text-xs text-zinc-500">{fmtQty(left)} outstanding of {fmtQty(l.quantity)}</p>
              </div>
              <input aria-label="Quantity to receive" className="field w-28 text-right" inputMode="decimal" value={qty[l.id] ?? String(left)} onChange={(e) => setQty((s) => ({ ...s, [l.id]: e.target.value }))} />
            </div>
            {l.product.trackBatches && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Field label="Batch"><Input value={batch[l.id]?.code ?? ''} onChange={(e) => setBatch((s) => ({ ...s, [l.id]: { code: e.target.value, expiry: s[l.id]?.expiry ?? '' } }))} placeholder="LOT-…" /></Field>
                <Field label="Expiry"><Input type="date" value={batch[l.id]?.expiry ?? ''} onChange={(e) => setBatch((s) => ({ ...s, [l.id]: { code: s[l.id]?.code ?? '', expiry: e.target.value } }))} /></Field>
              </div>
            )}
          </li>
        ))}
      </ul>
      {err && <p className="mt-3 text-sm text-danger">{err}</p>}
    </Sheet>
  );
}

function BillSheet({ po, open, onOpenChange }: { po: PurchaseOrder; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [ref, setRef] = useState('');
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const save = useAction<unknown, DocRef>((body) => ({ path: '/supplier-bills', body }), {
    success: (r) => `Bill ${r.number} recorded`,
    invalidate: ['/purchase-orders', '/supplier-bills', '/payables'],
    onSuccess: () => onOpenChange(false),
  });
  const err = save.error instanceof ApiError ? save.error.message : null;
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Record supplier bill"
      description="Bills everything received and not yet billed. Due date follows the supplier's terms."
      footer={
        <>
          <button className="btn-ghost" onClick={() => onOpenChange(false)}>Cancel</button>
          <button className="btn-primary" disabled={!ref || save.isPending} onClick={() => save.mutate({ purchaseOrderId: po.id, supplierReference: ref, issueDate })}>{save.isPending ? 'Saving…' : 'Record bill'}</button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Supplier invoice number"><Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder="e.g. INV-88231" autoFocus /></Field>
        <Field label="Invoice date"><Input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} /></Field>
        {err && <p className="text-sm text-danger">{err}</p>}
      </div>
    </Sheet>
  );
}
