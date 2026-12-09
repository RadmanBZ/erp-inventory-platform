'use client';
import { ArrowRight } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { LineEditor, newLine, toPayload, type EditableLine } from '@/components/forms/line-editor';
import { Card } from '@/components/ui/card';
import { DetailHeader } from '@/components/ui/detail';
import { Field, Select, Textarea } from '@/components/ui/form';
import { useAction } from '@/hooks/use-action';
import { useWarehouses } from '@/hooks/use-lookups';
import { ApiError } from '@/lib/api';
import type { DocRef } from '@/lib/types';
import { t } from '@/lib/i18n';

export default function NewTransferPage() {
  const router = useRouter();
  const whs = useWarehouses();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<EditableLine[]>([newLine()]);
  const create = useAction<unknown, DocRef>((body) => ({ path: '/transfers', body }), {
    success: (r) => t('Transfer {number} created', {
      number: r.number
    }),
    invalidate: ['/transfers'],
    onSuccess: (r) => router.push(`/inventory/transfers/${r.id}`),
  });
  const payload = toPayload(lines, false);
  const ready = from && to && from !== to && payload.length > 0;
  const err = create.error instanceof ApiError ? create.error.message : null;

  return (
    <>
      <DetailHeader back={{ href: '/inventory/transfers', label: t('Transfers') }} eyebrow={t('New')} title={t('Stock transfer')} />
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) create.mutate({ fromWarehouseId: from, toWarehouseId: to, note: note || null, lines: payload });
        }}
      >
        <Card className="grid gap-4 p-5 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
          <Field label={t('From warehouse')}>
            <Select value={from} onChange={(e) => setFrom(e.target.value)} required>
              <option value="">{t('Select…')}</option>
              {whs.data?.map((w) => <option key={w.id} value={w.id}>{w.code} · {w.name}</option>)}
            </Select>
          </Field>
          <div className="hidden h-10 place-items-center sm:grid"><ArrowRight className='size-5 text-crimson-400 rtl:-scale-x-100' /></div>
          <Field label={t('To warehouse')} error={from && from === to ? { message: t('Pick a different warehouse') } : undefined}>
            <Select value={to} onChange={(e) => setTo(e.target.value)} required>
              <option value="">{t('Select…')}</option>
              {whs.data?.map((w) => <option key={w.id} value={w.id}>{w.code} · {w.name}</option>)}
            </Select>
          </Field>
        </Card>
        <Card className="p-5">
          <h3 className="mb-4 text-sm font-semibold text-zinc-100">{t('Items')}</h3>
          <LineEditor lines={lines} onChange={setLines} showPrice={false} showDiscount={false} />
        </Card>
        <Card className="p-5">
          <Field label={t('Note')}><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('Optional, e.g. driver or vehicle')} /></Field>
        </Card>
        {err && <p className="text-sm text-danger">{err}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-ghost" onClick={() => router.back()}>{t('Cancel')}</button>
          <button className="btn-primary" disabled={!ready || create.isPending}>{create.isPending ? t('Saving…') : t('Create draft')}</button>
        </div>
      </form>
    </>
  );
}
