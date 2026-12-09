'use client';
import { PAYMENT_METHOD } from '@rayza/shared';
import { Ban, Download, Receipt, Undo2 } from 'lucide-react';
import { motion } from 'motion/react';
import Link from 'next/link';
import { use, useState } from 'react';
import { Related } from '@/components/docs/doc-parts';
import { Logo } from '@/components/ui/logo';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { DetailHeader, DetailSkeleton } from '@/components/ui/detail';
import { Field, Input, Select } from '@/components/ui/form';
import { ConfirmDialog, Sheet } from '@/components/ui/sheet';
import { Progress } from '@/components/ui/stat';
import { useAction } from '@/hooks/use-action';
import { useGet } from '@/hooks/use-list';
import { useWarehouses } from '@/hooks/use-lookups';
import { ApiError, download } from '@/lib/api';
import { fmtDate, fmtQty, formatMoney, humanize } from '@/lib/format';
import type { DocRef, Invoice } from '@/lib/types';
import { useSession } from '@/providers/session';
import { t, tr } from '@/lib/i18n';

export default function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useSession();
  const [dialog, setDialog] = useState<null | 'pay' | 'credit' | 'void'>(null);
  const [voidReason, setVoidReason] = useState('');
  const [downloading, setDownloading] = useState(false);
  const { data: inv, isLoading } = useGet<Invoice>(`/invoices/${id}`);
  const voidAct = useAction(() => ({ path: `/invoices/${id}/void`, body: { reason: voidReason } }), {
    success: t('Invoice voided'),
    invalidate: ['/invoices', '/receivables', '/sales-orders'],
    onSuccess: () => setDialog(null),
  });
  if (isLoading || !inv) return <DetailSkeleton />;
  const balance = Number(inv.balance);
  const open = ['ISSUED', 'PARTIALLY_PAID'].includes(inv.status);
  const overdue = open && new Date(inv.dueDate) < new Date();
  const paidPct = Number(inv.total) ? (Number(inv.amountPaid) + Number(inv.amountCredited)) / Number(inv.total) : 0;
  const seller = inv.snapshot?.seller ?? {};
  const buyer = inv.snapshot?.buyer ?? {};

  return (
    <>
      <DetailHeader
        back={{ href: '/invoices', label: t('Tax invoices') }}
        eyebrow={t('Tax invoice')}
        title={inv.number}
        badge={overdue ? <Badge tone="danger" dot>{t('Overdue')}</Badge> : <StatusBadge status={tr(inv.status)} />}
        meta={<><Link href={`/customers/${inv.customer.id}`} className="hover:text-crimson-300">{inv.customer.name}</Link><span>{t('Issued {fmtDate}', {
            fmtDate: fmtDate(inv.issueDate)
          })}</span><span>{t('Due {fmtDate}', {
            fmtDate: fmtDate(inv.dueDate)
          })}</span></>}
        actions={
          <>
            <button
              className="btn-ghost"
              disabled={downloading}
              onClick={async () => {
                setDownloading(true);
                try {
                  await download(`/invoices/${id}/pdf`, `${inv.number}.pdf`);
                } finally {
                  setDownloading(false);
                }
              }}
            >
              <Download className="size-4" /> {downloading ? t('Preparing…') : t('PDF')}
            </button>
            {inv.status === 'ISSUED' && Number(inv.amountPaid) === 0 && Number(inv.amountCredited) === 0 && can('invoices.issue') && <button className="btn-danger" onClick={() => setDialog('void')}><Ban className="size-4" /> {t('Void')}</button>}
            {open && can('invoices.issue') && <button className="btn-ghost" onClick={() => setDialog('credit')}><Undo2 className='size-4 rtl:-scale-x-100' /> {t('Credit note')}</button>}
            {open && balance > 0 && can('finance.write') && <button className="btn-primary" onClick={() => setDialog('pay')}><Receipt className="size-4" /> {t('Record payment')}</button>}
          </>
        }
      />
      <div className="grid gap-4 xl:grid-cols-3">
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="xl:col-span-2">
          <Card className="relative overflow-hidden p-0">
            <div className="pointer-events-none absolute -top-24 -end-24 size-72 rounded-full bg-crimson-600/15 blur-3xl" />
            <div className="relative flex flex-col gap-6 border-b border-white/[0.06] p-6 sm:flex-row sm:justify-between">
              <div>
                <Logo />
                <p className="mt-4 text-sm font-medium text-zinc-100">{seller.name}</p>
                <p className="mt-1 max-w-xs text-xs leading-relaxed text-zinc-500">{seller.address}</p>
                {seller.vatNumber && <p className="mt-1 font-mono text-xs text-zinc-400">{t('VATIN {vatNumber}', {
                    vatNumber: seller.vatNumber
                  })}</p>}
              </div>
              <div className="sm:text-end">
                <p className="text-[11px] font-semibold tracking-[0.2em] text-crimson-300 uppercase">{t('Tax invoice')}</p>
                <p className="mt-2 font-mono text-lg text-white">{inv.number}</p>
                <p className="mt-3 text-xs text-zinc-500">{t('Bill to')}</p>
                <p className="text-sm text-zinc-100">{buyer.name ?? inv.customer.name}</p>
                {buyer.vatNumber && <p className="font-mono text-xs text-zinc-400">{t('VATIN {vatNumber}', {
                    vatNumber: buyer.vatNumber
                  })}</p>}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead>
                  <tr className="text-[11px] tracking-wider text-zinc-500 uppercase">
                    <th className="px-6 py-3 text-start font-semibold">{t('Item')}</th>
                    <th className="px-3 py-3 text-end font-semibold">{t('Qty')}</th>
                    <th className="px-3 py-3 text-end font-semibold">{t('Price')}</th>
                    <th className="px-3 py-3 text-end font-semibold">{t('VAT')}</th>
                    <th className="px-6 py-3 text-end font-semibold">{t('Net')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {inv.lines.map((l) => (
                    <tr key={l.id}>
                      <td className="px-6 py-3">
                        <span className="block text-zinc-100">{tr(l.description)}</span>
                        <span className="font-mono text-[11px] text-zinc-500">{l.product.sku}{Number(l.creditedQty) > 0 && <span className="ms-2 text-crimson-300">{t('credited {fmtQty}', {
                            fmtQty: fmtQty(l.creditedQty)
                          })}</span>}</span>
                      </td>
                      <td className="px-3 py-3 text-end tabular-nums">{fmtQty(l.quantity)}</td>
                      <td className="px-3 py-3 text-end tabular-nums text-zinc-400">{formatMoney(l.unitPrice)}</td>
                      <td className="px-3 py-3 text-end tabular-nums text-zinc-500">{Number(l.vatRate)}%</td>
                      <td className="px-6 py-3 text-end tabular-nums text-zinc-100">{formatMoney(l.lineNet)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col gap-6 border-t border-white/[0.06] p-6 sm:flex-row sm:justify-between">
              <div className="text-xs text-zinc-500">
                {inv.salesOrder && <p>{t('Order')} <Link href={`/sales-orders/${inv.salesOrder.id}`} className="font-mono text-zinc-300 hover:text-crimson-300">{inv.salesOrder.number}</Link></p>}
                <p className="mt-1">{t('Payment due {fmtDate}', {
                    fmtDate: fmtDate(inv.dueDate)
                  })}</p>
              </div>
              <dl className="w-full space-y-1.5 text-sm sm:w-64">
                <div className="flex justify-between"><dt className="text-zinc-500">{t('Subtotal')}</dt><dd className="tabular-nums">{formatMoney(inv.subtotal)}</dd></div>
                {inv.vatBreakdown?.map((b) => <div key={b.rate} className="flex justify-between"><dt className="text-zinc-500">{t('VAT {rate}% on {formatMoney}', {
                    rate: Number(b.rate),
                    formatMoney: formatMoney(b.taxable)
                  })}</dt><dd className="tabular-nums">{formatMoney(b.vat)}</dd></div>)}
                <div className="my-2 h-px bg-white/[0.08]" />
                <div className="flex items-baseline justify-between"><dt className="text-zinc-400">{t('Total OMR')}</dt><dd className="text-gradient text-2xl font-semibold tabular-nums">{formatMoney(inv.total)}</dd></div>
              </dl>
            </div>
          </Card>
        </motion.div>
        <div className="space-y-4">
          <Card className="p-5">
            <p className="text-xs tracking-wider text-zinc-500 uppercase">{t('Balance due')}</p>
            <p className={`mt-1 text-3xl font-semibold tabular-nums ${balance > 0 ? (overdue ? 'text-danger' : 'text-white') : 'text-success'}`}>{formatMoney(inv.balance)}</p>
            <Progress value={paidPct} className="mt-4" />
            <div className="mt-3 flex justify-between text-xs text-zinc-500">
              <span>{t('Paid {formatMoney}', {
                  formatMoney: formatMoney(inv.amountPaid)
                })}</span>
              <span>{t('Credited {formatMoney}', {
                  formatMoney: formatMoney(inv.amountCredited)
                })}</span>
            </div>
            {can('reports.read') && Number(inv.costTotal) > 0 && (
              <p className="mt-4 border-t border-white/[0.06] pt-3 text-xs text-zinc-500">{t('Gross margin')} <span className="text-zinc-200">{(((Number(inv.subtotal) - Number(inv.costTotal)) / Number(inv.subtotal)) * 100).toFixed(1)}%</span> {t('on cost {formatMoney}', {
                  formatMoney: formatMoney(inv.costTotal)
                })}
              </p>
            )}
          </Card>
          <Related title={t('Payments')} items={inv.payments.map((p) => ({ id: p.id, label: p.number, meta: `${fmtDate(p.paidAt)} · ${humanize(p.method)}${p.reference ? ` · ${p.reference}` : ''}`, trailing: <span className="text-sm tabular-nums text-success">{formatMoney(p.amount)}</span> }))} />
          <Related title={t('Credit notes')} items={inv.creditNotes.map((c) => ({ id: c.id, label: c.number, meta: `${fmtDate(c.issueDate)} · ${tr(c.reason)}`, trailing: <span className="text-sm tabular-nums text-crimson-300">−{formatMoney(c.total)}</span> }))} />
        </div>
      </div>
      <PaymentSheet inv={inv} open={dialog === 'pay'} onOpenChange={(o) => setDialog(o ? 'pay' : null)} />
      <CreditSheet inv={inv} open={dialog === 'credit'} onOpenChange={(o) => setDialog(o ? 'credit' : null)} />
      <ConfirmDialog
        open={dialog === 'void'}
        onOpenChange={(o) => !o && setDialog(null)}
        title={t('Void {number}?', {
          number: inv.number
        })}
        body={t(
          'The number stays used (no gaps) and the invoice is excluded from VAT and receivables. Delivered quantities become invoiceable again.'
        )}
        confirmLabel={t('Void invoice')}
        danger
        busy={voidAct.isPending}
        onConfirm={() => voidReason.trim().length >= 3 && voidAct.mutate()}
      >
        <Field label={t('Reason')} className="mt-4"><Input value={voidReason} onChange={(e) => setVoidReason(e.target.value)} placeholder={t('e.g. issued to wrong customer')} /></Field>
      </ConfirmDialog>
    </>
  );
}

function PaymentSheet({ inv, open, onOpenChange }: { inv: Invoice; open: boolean; onOpenChange: (o: boolean) => void }) {
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<string>('BANK_TRANSFER');
  const [paidAt, setPaidAt] = useState(new Date().toISOString().slice(0, 10));
  const [reference, setReference] = useState('');
  const save = useAction<unknown, DocRef>((body) => ({ path: '/payments', body }), {
    success: (r) => t('Payment {number} recorded', {
      number: r.number
    }),
    invalidate: ['/invoices', '/payments', '/receivables', '/customers'],
    onSuccess: () => onOpenChange(false),
  });
  const value = amount || inv.balance;
  const err = save.error instanceof ApiError ? save.error.message : null;
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t('Record customer payment')}
      description={t('Against {number}. Overpayments are refused.', {
        number: inv.number
      })}
      footer={
        <>
          <button className="btn-ghost" onClick={() => onOpenChange(false)}>{t('Cancel')}</button>
          <button className="btn-primary" disabled={!(Number(value) > 0) || save.isPending} onClick={() => save.mutate({ direction: 'IN', invoiceId: inv.id, amount: value, method, paidAt, reference: reference || null })}>{save.isPending ? t('Saving…') : t('Record {formatMoney}', {
            formatMoney: formatMoney(value)
          })}</button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t('Amount (OMR)')} hint={t('Balance {formatMoney}', {
          formatMoney: formatMoney(inv.balance)
        })}><Input inputMode="decimal" value={value} onChange={(e) => setAmount(e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('Method')}><Select value={method} onChange={(e) => setMethod(e.target.value)}>{PAYMENT_METHOD.map((m) => <option key={m} value={m}>{humanize(m)}</option>)}</Select></Field>
          <Field label={t('Date')}><Input type="date" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} /></Field>
        </div>
        <Field label={t('Reference')}><Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder={t('Bank ref or cheque no.')} /></Field>
        {err && <p className="text-sm text-danger">{err}</p>}
      </div>
    </Sheet>
  );
}

function CreditSheet({ inv, open, onOpenChange }: { inv: Invoice; open: boolean; onOpenChange: (o: boolean) => void }) {
  const whs = useWarehouses();
  const [qty, setQty] = useState<Record<string, string>>({});
  const [reason, setReason] = useState('');
  const [restock, setRestock] = useState('');
  const save = useAction<unknown, DocRef>((body) => ({ path: '/credit-notes', body }), {
    success: (r) => t('Credit note {number} issued', {
      number: r.number
    }),
    invalidate: ['/invoices', '/credit-notes', '/receivables', '/stock'],
    onSuccess: () => onOpenChange(false),
  });
  const lines = inv.lines.map((l) => ({ invoiceLineId: l.id, quantity: qty[l.id] ?? '' })).filter((x) => Number(x.quantity) > 0);
  const err = save.error instanceof ApiError ? save.error.message : null;
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      wide
      title={t('Issue credit note')}
      description={t('Credits quantities at the original invoice price and VAT.')}
      footer={
        <>
          <button className="btn-ghost" onClick={() => onOpenChange(false)}>{t('Cancel')}</button>
          <button className="btn-primary" disabled={!lines.length || reason.trim().length < 3 || save.isPending} onClick={() => save.mutate({ invoiceId: inv.id, reason, restockWarehouseId: restock || null, lines })}>{save.isPending ? t('Issuing…') : t('Issue credit note')}</button>
        </>
      }
    >
      <ul className="space-y-2">
        {inv.lines.map((l) => {
          const left = Number(l.quantity) - Number(l.creditedQty);
          return (
            <li key={l.id} className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.02] p-3 ring-1 ring-white/[0.05]">
              <div className="min-w-0">
                <p className="truncate text-sm text-zinc-100">{tr(l.description)}</p>
                <p className="text-xs text-zinc-500">{t('{fmtQty} creditable · {formatMoney} each', {
                    fmtQty: fmtQty(left),
                    formatMoney: formatMoney(l.unitPrice)
                  })}</p>
              </div>
              <input aria-label={t('Quantity to credit')} className="field w-24 text-end" inputMode="decimal" disabled={left <= 0} placeholder="0" value={qty[l.id] ?? ''} onChange={(e) => setQty((s) => ({ ...s, [l.id]: e.target.value }))} />
            </li>
          );
        })}
      </ul>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Field label={t('Reason')}><Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('Damaged on arrival')} /></Field>
        <Field label={t('Return goods to')} hint={t('Leave empty if nothing comes back')}>
          <Select value={restock} onChange={(e) => setRestock(e.target.value)}>
            <option value="">{t('No restock')}</option>
            {whs.data?.map((w) => <option key={w.id} value={w.id}>{w.code} · {w.name}</option>)}
          </Select>
        </Field>
      </div>
      {err && <p className="mt-3 text-sm text-danger">{err}</p>}
    </Sheet>
  );
}
