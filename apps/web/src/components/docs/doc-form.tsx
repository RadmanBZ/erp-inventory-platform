'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { LineEditor, newLine, toPayload, type EditableLine } from '@/components/forms/line-editor';
import { Card } from '@/components/ui/card';
import { DetailHeader } from '@/components/ui/detail';
import { Field, Input, Select, Textarea } from '@/components/ui/form';
import { useAction } from '@/hooks/use-action';
import { useWarehouses } from '@/hooks/use-lookups';
import { api, ApiError } from '@/lib/api';
import type { DocRef, Party, Product } from '@/lib/types';
import { t, tr } from '@/lib/i18n';

const today = () => new Date().toISOString().slice(0, 10);
const plusDays = (d: number) => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);

export interface DocFormConfig {
  kind: string;
  back: { href: string; label: string };
  path: string;
  detailHref: (id: string) => string;
  partyKey: 'customerId' | 'supplierId';
  partyLabel: string;
  parties: Party[] | undefined;
  warehouse?: boolean;
  dates: { key: string; label: string; required?: boolean; defaultDays?: number }[];
  priceOf?: (p: Product) => string;
  /** Re-price lines through the customer's price list when the party changes. */
  customerPricing?: boolean;
  showDiscount?: boolean;
  invalidate: string[];
  submitLabel: string;
  initialPartyId?: string;
}

/** One form for purchase orders, quotations and sales orders: party, dates, priced lines, notes. */
export function DocForm(cfg: DocFormConfig) {
  const router = useRouter();
  const whs = useWarehouses();
  const [partyId, setPartyId] = useState(cfg.initialPartyId ?? '');
  const [warehouseChoice, setWarehouseId] = useState('');
  const warehouseId = warehouseChoice || whs.data?.[0]?.id || '';
  const [dates, setDates] = useState<Record<string, string>>(() =>
    Object.fromEntries(cfg.dates.map((d) => [d.key, d.defaultDays === undefined ? '' : d.defaultDays === 0 ? today() : plusDays(d.defaultDays)])),
  );
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<EditableLine[]>([newLine()]);
  const priced = useRef(new Set<string>());

  // Price-list aware pricing: each product is priced once per customer.
  useEffect(() => {
    if (!cfg.customerPricing || !partyId) return;
    const pending = lines.filter((l) => l.productId && !priced.current.has(`${partyId}:${l.productId}`));
    if (!pending.length) return;
    pending.forEach((l) => priced.current.add(`${partyId}:${l.productId}`));
    api<Record<string, { price: string; vatRate: string }>>('/pricing', { query: { customerId: partyId, productIds: pending.map((l) => l.productId).join(',') } })
      .then((prices) =>
        setLines((cur) =>
          cur.map((l) => {
            const p = prices[l.productId];
            return p && pending.some((x) => x.key === l.key) ? { ...l, unitPrice: String(Number(p.price)), vatRate: p.vatRate } : l;
          }),
        ),
      )
      .catch(() => undefined);
  }, [lines, partyId, cfg.customerPricing]);

  const create = useAction<unknown, DocRef>((body) => ({ path: cfg.path, body }), {
    success: (r) => t('{kind} {number} created', {
      kind: cfg.kind,
      number: r.number
    }),
    invalidate: cfg.invalidate,
    onSuccess: (r) => router.push(cfg.detailHref(r.id)),
  });
  const payload = toPayload(lines).map((l) => (cfg.showDiscount === false ? { productId: l.productId, quantity: l.quantity, unitPrice: (l as { unitPrice: string }).unitPrice, vatRate: (l as { vatRate: string }).vatRate } : l));
  const ready = partyId && payload.length && cfg.dates.every((d) => !d.required || dates[d.key]) && (!cfg.warehouse || warehouseId);
  const err = create.error instanceof ApiError ? create.error.message : null;
  const party = cfg.parties?.find((p) => p.id === partyId);

  return (
    <>
      <DetailHeader back={cfg.back} eyebrow={t('New')} title={tr(cfg.kind)} />
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!ready) return;
          create.mutate({
            [cfg.partyKey]: partyId,
            ...(cfg.warehouse ? { warehouseId } : {}),
            ...Object.fromEntries(cfg.dates.map((d) => [d.key, dates[d.key] || null])),
            notes: notes || null,
            lines: payload,
          });
        }}
      >
        <Card className="grid gap-4 p-5 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={tr(cfg.partyLabel)} className="sm:col-span-2" hint={party ? t('Net {days} days', { days: party.paymentTermsDays }) + (party.priceList ? ` · ${party.priceList.name}` : '') : undefined}>
            <Select value={partyId} onChange={(e) => setPartyId(e.target.value)} required>
              <option value="">{t('Select…')}</option>
              {cfg.parties?.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
          {cfg.warehouse && (
            <Field label={t('Warehouse')}>
              <Select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
                {whs.data?.map((w) => <option key={w.id} value={w.id}>{w.code} · {w.name}</option>)}
              </Select>
            </Field>
          )}
          {cfg.dates.map((d) => (
            <Field key={d.key} label={tr(d.label)}>
              <Input type="date" value={dates[d.key]} required={d.required} onChange={(e) => setDates((s) => ({ ...s, [d.key]: e.target.value }))} />
            </Field>
          ))}
        </Card>
        <Card className="p-5">
          <h3 className="mb-4 text-sm font-semibold text-zinc-100">{t('Lines')}</h3>
          <LineEditor lines={lines} onChange={setLines} priceOf={cfg.priceOf} showDiscount={cfg.showDiscount !== false} />
        </Card>
        <Card className="p-5">
          <Field label={t('Notes')}><Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t('Shown on the document')} /></Field>
        </Card>
        {err && <p className="text-sm text-danger" role="alert">{err}</p>}
        <div className="sticky bottom-20 z-10 flex justify-end gap-2 lg:bottom-4">
          <button type="button" className="btn-ghost bg-ink-900/90 backdrop-blur" onClick={() => router.back()}>{t('Cancel')}</button>
          <button className="btn-primary" disabled={!ready || create.isPending}>{create.isPending ? t('Saving…') : cfg.submitLabel}</button>
        </div>
      </form>
    </>
  );
}
