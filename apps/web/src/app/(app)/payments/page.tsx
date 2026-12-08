'use client';

import { PAYMENT_METHOD } from '@ledgr/shared';
import { ArrowDownLeft, ArrowUpRight, Send } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { DocList } from '@/components/docs/doc-list';
import { Badge } from '@/components/ui/badge';
import { Field, Input, Select } from '@/components/ui/form';
import { Segmented } from '@/components/ui/segmented';
import { Sheet } from '@/components/ui/sheet';
import { useAction } from '@/hooks/use-action';
import { useList } from '@/hooks/use-list';
import { ApiError } from '@/lib/api';
import { fmtDate, formatMoney, humanize } from '@/lib/format';
import type { DocRef } from '@/lib/types';
import { useSession } from '@/providers/session';

interface Row { id: string; number: string; direction: 'IN' | 'OUT'; partyName: string; amount: string; method: string; paidAt: string; reference: string | null; invoice: { id: string; number: string } | null; bill: { id: string; number: string } | null }

export default function PaymentsPage() {
  const { can } = useSession();
  const [dir, setDir] = useState<'' | 'IN' | 'OUT'>('');
  const [open, setOpen] = useState(false);
  return (
    <>
      <DocList<Row>
        eyebrow="Finance"
        title="Payments"
        description="Money in from customers and out to suppliers, each allocated to exactly one document."
        path="/payments"
        params={{ direction: dir || undefined }}
        filters={<Segmented value={dir} onChange={setDir} options={[{ value: '', label: 'All' }, { value: 'IN', label: 'Received' }, { value: 'OUT', label: 'Paid' }]} />}
        searchPlaceholder="Search number, party or reference"
        actions={can('finance.write') && <button className="btn-primary" onClick={() => setOpen(true)}><Send className="size-4" /> Pay a bill</button>}
        href={(r) => (r.invoice ? `/invoices/${r.invoice.id}` : undefined)}
        columns={[
          { key: 'n', header: 'Number', cell: (r) => <span className="font-mono text-xs">{r.number}</span> },
          { key: 'dir', header: '', cell: (r) => (r.direction === 'IN' ? <Badge tone="success"><ArrowDownLeft className="size-3" /> In</Badge> : <Badge tone="crimson"><ArrowUpRight className="size-3" /> Out</Badge>) },
          { key: 'p', header: 'Party', cell: (r) => r.partyName },
          { key: 'doc', header: 'Document', cell: (r) => <span className="font-mono text-xs text-zinc-400">{r.invoice?.number ?? r.bill?.number}</span> },
          { key: 'm', header: 'Method', cell: (r) => humanize(r.method), hideOnMobile: true },
          { key: 'd', header: 'Date', cell: (r) => fmtDate(r.paidAt) },
          { key: 'a', header: 'Amount', align: 'right', cell: (r) => <span className={r.direction === 'IN' ? 'font-medium text-success' : 'font-medium text-crimson-300'}>{r.direction === 'IN' ? '+' : '−'}{formatMoney(r.amount)}</span> },
        ]}
        mobile={{ title: (r) => r.partyName, subtitle: (r) => `${r.number} · ${humanize(r.method)} · ${fmtDate(r.paidAt)}`, trailing: (r) => <span className={r.direction === 'IN' ? 'text-success' : 'text-crimson-300'}>{r.direction === 'IN' ? '+' : '−'}{formatMoney(r.amount)}</span> }}
      />
      <PayBillSheet open={open} onOpenChange={setOpen} />
    </>
  );
}

interface Bill { id: string; number: string; supplierReference: string; total: string; amountPaid: string; dueDate: string; supplier: { name: string } }

function PayBillSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const bills = useList<Bill>('/supplier-bills', { status: 'OPEN' });
  const partial = useList<Bill>('/supplier-bills', { status: 'PARTIALLY_PAID' });
  const all = [...(partial.data?.pages.flatMap((p) => p.items) ?? []), ...(bills.data?.pages.flatMap((p) => p.items) ?? [])];
  const [billId, setBillId] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<string>('BANK_TRANSFER');
  const [paidAt, setPaidAt] = useState(new Date().toISOString().slice(0, 10));
  const [reference, setReference] = useState('');
  const bill = all.find((b) => b.id === billId);
  const due = bill ? (Number(bill.total) - Number(bill.amountPaid)).toFixed(3) : '';
  const save = useAction<unknown, DocRef>((body) => ({ path: '/payments', body }), {
    success: (r) => `Payment ${r.number} recorded`,
    invalidate: ['/payments', '/supplier-bills', '/payables'],
    onSuccess: () => {
      onOpenChange(false);
      setBillId('');
      setAmount('');
    },
  });
  const value = amount || due;
  const err = save.error instanceof ApiError ? save.error.message : null;
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Pay a supplier bill"
      description="Outgoing payments are allocated to one bill and can't exceed its balance."
      footer={
        <>
          <button className="btn-ghost" onClick={() => onOpenChange(false)}>Cancel</button>
          <button className="btn-primary" disabled={!bill || !(Number(value) > 0) || save.isPending} onClick={() => save.mutate({ direction: 'OUT', billId, amount: value, method, paidAt, reference: reference || null })}>{save.isPending ? 'Saving…' : value ? `Pay ${formatMoney(value)}` : 'Pay'}</button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Bill" hint={bill ? `Due ${fmtDate(bill.dueDate)} · balance ${formatMoney(due)}` : `${all.length} open bills`}>
          <Select value={billId} onChange={(e) => { setBillId(e.target.value); setAmount(''); }}>
            <option value="">Select…</option>
            {all.map((b) => <option key={b.id} value={b.id}>{b.supplier.name} · {b.number} · {formatMoney(Number(b.total) - Number(b.amountPaid))}</option>)}
          </Select>
        </Field>
        <Field label="Amount (OMR)"><Input inputMode="decimal" value={value} onChange={(e) => setAmount(e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Method"><Select value={method} onChange={(e) => setMethod(e.target.value)}>{PAYMENT_METHOD.map((m) => <option key={m} value={m}>{humanize(m)}</option>)}</Select></Field>
          <Field label="Date"><Input type="date" value={paidAt} onChange={(e) => setPaidAt(e.target.value)} /></Field>
        </div>
        <Field label="Reference"><Input value={reference} onChange={(e) => setReference(e.target.value)} /></Field>
        <p className="text-xs text-zinc-500">Customer receipts are recorded from the invoice. <Link href="/invoices?view=overdue" className="text-crimson-300">Open invoices</Link></p>
        {err && <p className="text-sm text-danger">{err}</p>}
      </div>
    </Sheet>
  );
}
