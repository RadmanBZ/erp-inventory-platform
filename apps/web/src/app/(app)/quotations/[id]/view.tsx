'use client';
import { ArrowRightLeft, Send, ThumbsDown } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { use, useState } from 'react';
import { PricedLines, Totals } from '@/components/docs/doc-parts';
import { StatusBadge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { DetailHeader, DetailSkeleton, KeyValues, SectionTitle, Stepper } from '@/components/ui/detail';
import { Field, Select } from '@/components/ui/form';
import { ConfirmDialog } from '@/components/ui/sheet';
import { useAction } from '@/hooks/use-action';
import { useGet } from '@/hooks/use-list';
import { useWarehouses } from '@/hooks/use-lookups';
import { fmtDate } from '@/lib/format';
import type { DocLine, DocRef, Party } from '@/lib/types';
import { useSession } from '@/providers/session';
import { t } from '@/lib/i18n';

interface Quotation { id: string; number: string; status: string; validUntil: string; notes: string | null; subtotal: string; vatTotal: string; total: string; createdAt: string; salesOrderId: string | null; customer: Party; lines: DocLine[] }

const STEPS = ['Draft', 'Sent', 'Accepted'];
const STEP: Record<string, number> = { DRAFT: 0, SENT: 1, ACCEPTED: 2 };

export default function QuotationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const { can } = useSession();
  const whs = useWarehouses();
  const [confirm, setConfirm] = useState<null | 'send' | 'reject' | 'convert'>(null);
  const [warehouseId, setWarehouseId] = useState('');
  const { data: q, isLoading } = useGet<Quotation>(`/quotations/${id}`);
  const act = useAction<'send' | 'reject' | 'convert', DocRef>((a) => ({ path: `/quotations/${id}/${a}`, body: a === 'convert' ? { warehouseId: warehouseId || whs.data?.[0]?.id } : undefined }), {
    success: (r) => (confirm === 'convert' ? t('Order {number} created', {
      number: r.number
    }) : t('Quotation updated')),
    invalidate: ['/quotations', '/sales-orders'],
    onSuccess: (r, a) => {
      setConfirm(null);
      if (a === 'convert') router.push(`/sales-orders/${r.id}`);
    },
  });
  if (isLoading || !q) return <DetailSkeleton />;
  const live = ['DRAFT', 'SENT'].includes(q.status) && can('sales.write');
  const expired = new Date(q.validUntil) < new Date(new Date().toDateString());

  return (
    <>
      <DetailHeader
        back={{ href: '/quotations', label: t('Quotations') }}
        eyebrow={t('Quotation')}
        title={q.number}
        badge={<StatusBadge status={expired && live ? 'EXPIRED' : q.status} />}
        meta={<><Link href={`/customers/${q.customer.id}`} className="hover:text-crimson-300">{q.customer.name}</Link><span>{t('Valid until {fmtDate}', {
            fmtDate: fmtDate(q.validUntil)
          })}</span></>}
        actions={
          <>
            {q.salesOrderId && <Link href={`/sales-orders/${q.salesOrderId}`} className="btn-ghost">{t('View order')}</Link>}
            {live && <button className="btn-ghost" onClick={() => setConfirm('reject')}><ThumbsDown className="size-4" /> {t('Reject')}</button>}
            {live && q.status === 'DRAFT' && <button className="btn-ghost" onClick={() => setConfirm('send')}><Send className='size-4 rtl:-scale-x-100' /> {t('Mark sent')}</button>}
            {live && !expired && <button className="btn-primary" onClick={() => setConfirm('convert')}><ArrowRightLeft className='size-4 rtl:-scale-x-100' /> {t('Convert to order')}</button>}
          </>
        }
      />
      <Stepper steps={STEPS} current={STEP[q.status] ?? 0} cancelled={['REJECTED', 'EXPIRED'].includes(q.status)} />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <SectionTitle>{t('Lines')}</SectionTitle>
          <PricedLines lines={q.lines} />
          {q.notes && <Card className="p-5 text-sm text-zinc-400">{q.notes}</Card>}
        </div>
        <div className="space-y-4">
          <Totals subtotal={q.subtotal} vat={q.vatTotal} total={q.total} />
          <Card className="p-5"><KeyValues items={[['Created', fmtDate(q.createdAt)], ['Price list', q.customer.priceList?.name ?? 'Default'], ['Terms', t('Net {days} days', { days: q.customer.paymentTermsDays })]]} /></Card>
        </div>
      </div>
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm === 'convert' ? t('Convert to sales order') : confirm === 'send' ? t('Mark as sent?') : t('Reject this quotation?')}
        body={confirm === 'convert' ? t('A draft order is created with the same lines and prices.') : confirm === 'send' ? t('Records that the customer has received the offer.') : t('The quotation is closed.')}
        confirmLabel={confirm === 'convert' ? t('Create order') : confirm === 'send' ? t('Mark sent') : t('Reject')}
        danger={confirm === 'reject'}
        busy={act.isPending}
        onConfirm={() => confirm && act.mutate(confirm)}
      >
        {confirm === 'convert' && (
          <Field label={t('Ship from')} className="mt-4">
            <Select value={warehouseId || whs.data?.[0]?.id || ''} onChange={(e) => setWarehouseId(e.target.value)}>
              {whs.data?.map((w) => <option key={w.id} value={w.id}>{w.code} · {w.name}</option>)}
            </Select>
          </Field>
        )}
      </ConfirmDialog>
    </>
  );
}
