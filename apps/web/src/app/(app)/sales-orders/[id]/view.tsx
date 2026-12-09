'use client';
import { CheckCircle2, FileText, Truck, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { use, useState } from 'react';
import { PricedLines, Related, Totals } from '@/components/docs/doc-parts';
import { StatusBadge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { DetailHeader, DetailSkeleton, KeyValues, SectionTitle, Stepper } from '@/components/ui/detail';
import { Field, Textarea } from '@/components/ui/form';
import { ConfirmDialog, Sheet } from '@/components/ui/sheet';
import { useAction } from '@/hooks/use-action';
import { useGet } from '@/hooks/use-list';
import { ApiError } from '@/lib/api';
import { fmtDate, fmtQty, formatMoney } from '@/lib/format';
import type { DocRef, SalesOrder } from '@/lib/types';
import { useSession } from '@/providers/session';
import { t, tr } from '@/lib/i18n';

const STEPS = ['Draft', 'Confirmed', 'Delivering', 'Delivered', 'Invoiced'];
const STEP: Record<string, number> = { DRAFT: 0, CONFIRMED: 1, PARTIALLY_DELIVERED: 2, DELIVERED: 3, INVOICED: 4, CANCELLED: 0 };

export default function SalesOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { can } = useSession();
  const [dialog, setDialog] = useState<null | 'confirm' | 'cancel' | 'deliver' | 'invoice'>(null);
  const { data: so, isLoading } = useGet<SalesOrder>(`/sales-orders/${id}`);
  const act = useAction((a: 'confirm' | 'cancel') => ({ path: `/sales-orders/${id}/${a}` }), {
    success: t('Order updated'),
    invalidate: ['/sales-orders', '/stock'],
    onSuccess: () => setDialog(null),
  });
  const invoice = useAction<void, DocRef>(() => ({ path: '/invoices', body: { salesOrderId: id } }), {
    success: (r) => t('Tax invoice {number} issued', {
      number: r.number
    }),
    invalidate: ['/sales-orders', '/invoices', '/receivables'],
    onSuccess: (r) => router.push(`/invoices/${r.id}`),
  });
  if (isLoading || !so) return <DetailSkeleton />;
  const uninvoiced = so.lines.some((l) => Number(l.deliveredQty) > Number(l.invoicedQty));
  const deliverable = ['CONFIRMED', 'PARTIALLY_DELIVERED'].includes(so.status);
  const err = (act.error ?? invoice.error) instanceof ApiError ? (act.error ?? invoice.error)!.message : null;

  return (
    <>
      <DetailHeader
        back={{ href: '/sales-orders', label: t('Sales orders') }}
        eyebrow={t('Sales order')}
        title={so.number}
        badge={<StatusBadge status={tr(so.status)} />}
        meta={<><Link href={`/customers/${so.customer.id}`} className="hover:text-crimson-300">{so.customer.name}</Link><span>{t('Ordered {fmtDate}', {
            fmtDate: fmtDate(so.orderDate)
          })}</span>{so.warehouse && <span>{t('From {name}', {
            name: so.warehouse.name
          })}</span>}</>}
        actions={
          <>
            {['DRAFT', 'CONFIRMED'].includes(so.status) && can('sales.write') && <button className="btn-ghost" onClick={() => setDialog('cancel')}><X className="size-4" /> {t('Cancel')}</button>}
            {so.status === 'DRAFT' && can('sales.write') && <button className="btn-primary" onClick={() => setDialog('confirm')}><CheckCircle2 className="size-4" /> {t('Confirm')}</button>}
            {deliverable && can('sales.write') && <button className="btn-primary" onClick={() => setDialog('deliver')}><Truck className="size-4" /> {t('Deliver')}</button>}
            {uninvoiced && can('invoices.issue') && <button className={deliverable ? 'btn-ghost' : 'btn-primary'} onClick={() => setDialog('invoice')}><FileText className="size-4" /> {t('Issue invoice')}</button>}
          </>
        }
      />
      <Stepper steps={STEPS} current={STEP[so.status] ?? 0} cancelled={so.status === 'CANCELLED'} />
      {err && <p className="mb-4 rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger ring-1 ring-danger/20" role="alert">{err}</p>}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <SectionTitle>{t('Lines')}</SectionTitle>
          <PricedLines lines={so.lines} progress={[{ header: t('Delivered'), value: (l) => l.deliveredQty }, { header: t('Invoiced'), value: (l) => l.invoicedQty }]} />
          {so.notes && <Card className="p-5 text-sm text-zinc-400">{so.notes}</Card>}
        </div>
        <div className="space-y-4">
          <Totals subtotal={so.subtotal} vat={so.vatTotal} total={so.total} />
          <Card className="p-5"><KeyValues items={[['Requested', fmtDate(so.requestedDate)], ['Confirmed', fmtDate(so.confirmedAt)], ['Credit limit', Number(so.customer.creditLimit) ? formatMoney(so.customer.creditLimit!) : 'None'], ['Terms', t('Net {days} days', { days: so.customer.paymentTermsDays })]]} /></Card>
          <Related title={t('Deliveries')} items={so.deliveries.map((d) => ({ id: d.id, label: d.number, meta: t('{date} · {qty} units', { date: fmtDate(d.createdAt), qty: fmtQty(d.lines.reduce((s, l) => s + Number(l.quantity), 0)) }) }))} />
          <Related title={t('Invoices')} items={so.invoices.map((i) => ({ id: i.id, href: `/invoices/${i.id}`, label: i.number, meta: fmtDate(i.issueDate), trailing: <span className="text-end text-xs"><span className="block tabular-nums text-zinc-200">{formatMoney(i.total)}</span><StatusBadge status={tr(i.status)} /></span> }))} />
        </div>
      </div>
      <DeliverSheet so={so} open={dialog === 'deliver'} onOpenChange={(o) => setDialog(o ? 'deliver' : null)} />
      <ConfirmDialog
        open={dialog === 'confirm' || dialog === 'cancel' || dialog === 'invoice'}
        onOpenChange={(o) => !o && setDialog(null)}
        title={dialog === 'confirm' ? t('Confirm {number}?', {
          number: so.number
        }) : dialog === 'invoice' ? t('Issue tax invoice?') : t('Cancel {number}?', {
          number: so.number
        })}
        body={
          dialog === 'confirm'
            ? t(
            'Stock is reserved and the customer credit limit is checked. The order is synced to the CRM.'
          )
            : dialog === 'invoice'
              ? t(
            'Invoices everything delivered and not yet invoiced. Tax invoices are numbered without gaps and cannot be edited.'
          )
              : t('Any reservation is released.')
        }
        confirmLabel={dialog === 'confirm' ? t('Confirm order') : dialog === 'invoice' ? t('Issue invoice') : t('Cancel order')}
        danger={dialog === 'cancel'}
        busy={act.isPending || invoice.isPending}
        onConfirm={() => (dialog === 'invoice' ? invoice.mutate() : (dialog === 'confirm' || dialog === 'cancel') && act.mutate(dialog))}
      />
    </>
  );
}

function DeliverSheet({ so, open, onOpenChange }: { so: SalesOrder; open: boolean; onOpenChange: (o: boolean) => void }) {
  const remaining = so.lines.map((l) => ({ l, left: Math.max(0, Number(l.quantity) - Number(l.deliveredQty)) })).filter((x) => x.left > 0);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [note, setNote] = useState('');
  const save = useAction<unknown, DocRef>((body) => ({ path: '/deliveries', body }), {
    success: (r) => t('Delivery {number} shipped', {
      number: r.number
    }),
    invalidate: ['/sales-orders', '/deliveries', '/stock'],
    onSuccess: () => onOpenChange(false),
  });
  const lines = remaining.map(({ l, left }) => ({ salesOrderLineId: l.id, quantity: qty[l.id] ?? String(left) })).filter((x) => Number(x.quantity) > 0);
  const err = save.error instanceof ApiError ? save.error.message : null;
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      wide
      title={t('Ship a delivery')}
      description={t('From {name}. Stock leaves at current average cost.', {
        name: so.warehouse?.name ?? 'the order warehouse'
      })}
      footer={
        <>
          <button className="btn-ghost" onClick={() => onOpenChange(false)}>{t('Cancel')}</button>
          <button className="btn-primary" disabled={!lines.length || save.isPending} onClick={() => save.mutate({ salesOrderId: so.id, note: note || null, lines })}>{save.isPending ? t('Shipping…') : t('Ship {length} line(s)', {
            length: lines.length
          })}</button>
        </>
      }
    >
      <ul className="space-y-3">
        {remaining.map(({ l, left }) => (
          <li key={l.id} className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.02] p-3 ring-1 ring-white/[0.05]">
            <div className="min-w-0">
              <p className="truncate text-sm text-zinc-100">{l.product.name}</p>
              <p className="text-xs text-zinc-500">{t('{fmtQty} to ship', {
                  fmtQty: fmtQty(left)
                })}{l.available !== undefined ? t(' · {fmtQty} on hand', {
                  fmtQty: fmtQty(l.available)
                }) : ''}</p>
            </div>
            <input aria-label={t('Quantity to ship')} className="field w-28 text-end" inputMode="decimal" value={qty[l.id] ?? String(left)} onChange={(e) => setQty((s) => ({ ...s, [l.id]: e.target.value }))} />
          </li>
        ))}
      </ul>
      <Field label={t('Delivery note')} className="mt-4"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('Driver, vehicle, recipient…')} /></Field>
      {err && <p className="mt-3 text-sm text-danger">{err}</p>}
    </Sheet>
  );
}
