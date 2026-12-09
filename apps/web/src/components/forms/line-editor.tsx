'use client';
import { documentTotals, lineTotals, VAT_RATES, type VatCategory } from '@rayza/shared';
import { Plus, Trash2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { formatMoney } from '@/lib/format';
import type { Product } from '@/lib/types';
import { ProductPicker } from './product-picker';
import { t, tr } from '@/lib/i18n';

export interface EditableLine {
  key: string;
  productId: string;
  quantity: string;
  unitPrice: string;
  discountPct: string;
  vatRate: string;
}

export const newLine = (): EditableLine => ({ key: crypto.randomUUID(), productId: '', quantity: '1', unitPrice: '0', discountPct: '0', vatRate: '5' });

/**
 * Document lines with live, baisa-exact totals computed by the same function the API uses,
 * so what the user sees before saving is exactly what gets stored.
 */
export function LineEditor({
  lines,
  onChange,
  priceOf,
  showDiscount = true,
  showPrice = true,
}: {
  lines: EditableLine[];
  onChange: (l: EditableLine[]) => void;
  priceOf?: (p: Product) => string;
  showDiscount?: boolean;
  showPrice?: boolean;
}) {
  const set = (key: string, patch: Partial<EditableLine>) => onChange(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const valid = lines.filter((l) => l.productId && Number(l.quantity) > 0);
  const totals = documentTotals(valid);

  return (
    <div>
      <div className="hidden grid-cols-[minmax(0,1fr)_90px_110px_80px_110px_36px] gap-2 px-1 pb-2 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase md:grid">
        <span>{t('Product')}</span>
        <span className="text-end">{t('Qty')}</span>
        {showPrice ? <span className="text-end">{t('Unit price')}</span> : <span />}
        {showDiscount ? <span className="text-end">{t('Disc %')}</span> : <span />}
        {showPrice ? <span className="text-end">{t('Net')}</span> : <span />}
        <span />
      </div>
      <ul className="space-y-2">
        <AnimatePresence initial={false}>
          {lines.map((l) => {
            const tx = l.productId ? lineTotals(l) : null;
            return (
              <motion.li
                key={l.key}
                layout
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.25 }}
                className="grid grid-cols-2 gap-2 rounded-xl bg-white/[0.02] p-2 ring-1 ring-white/[0.05] md:grid-cols-[minmax(0,1fr)_90px_110px_80px_110px_36px] md:bg-transparent md:p-0 md:ring-0"
              >
                <div className="col-span-2 md:col-span-1">
                  <ProductPicker
                    value={l.productId}
                    exclude={lines.map((x) => x.productId)}
                    onChange={(p) =>
                      set(l.key, {
                        productId: p.id,
                        unitPrice: priceOf ? priceOf(p) : String(Number(p.salePrice)),
                        vatRate: String(VAT_RATES[p.vatCategory as VatCategory] ?? 5),
                      })
                    }
                  />
                </div>
                <input aria-label={t('Quantity')} className="field text-end" inputMode="decimal" value={l.quantity} onChange={(e) => set(l.key, { quantity: e.target.value })} />
                {showPrice ? (
                  <input aria-label={t('Unit price')} className="field text-end" inputMode="decimal" value={l.unitPrice} onChange={(e) => set(l.key, { unitPrice: e.target.value })} />
                ) : <span className="hidden md:block" />}
                {showDiscount ? (
                  <input aria-label={t('Discount percent')} className="field text-end" inputMode="decimal" value={l.discountPct} onChange={(e) => set(l.key, { discountPct: e.target.value })} />
                ) : <span className="hidden md:block" />}
                {showPrice ? (
                  <span className="flex h-10 items-center justify-end text-sm text-zinc-200 tabular-nums">{tx ? formatMoney(tx.net) : '—'}</span>
                ) : <span className="hidden md:block" />}
                <button
                  type="button"
                  onClick={() => onChange(lines.length > 1 ? lines.filter((x) => x.key !== l.key) : [newLine()])}
                  className="grid h-10 place-items-center rounded-lg text-zinc-600 hover:bg-danger/10 hover:text-danger"
                  aria-label={t('Remove line')}
                >
                  <Trash2 className="size-4" />
                </button>
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
      <button type="button" className="btn-ghost mt-3 h-8 text-xs" onClick={() => onChange([...lines, newLine()])}>
        <Plus className="size-3.5" /> {t('Add line')}</button>
      {showPrice && (
        <div className="mt-5 ms-auto max-w-xs space-y-1.5 rounded-xl bg-white/[0.02] p-4 text-sm ring-1 ring-white/[0.05]">
          <Row k="Subtotal" v={formatMoney(totals.subtotal)} />
          {totals.vatBreakdown.map((b) => <Row key={b.rate} k={t('VAT {rate}%', { rate: Number(b.rate) })} v={formatMoney(b.vat)} muted />)}
          <div className="my-2 h-px bg-white/[0.06]" />
          <Row k="Total" v={formatMoney(totals.total)} strong />
        </div>
      )}
    </div>
  );
}

function Row({ k, v, muted, strong }: { k: string; v: string; muted?: boolean; strong?: boolean }) {
  return (
    <div className="flex justify-between">
      <span className={muted ? 'text-zinc-500' : 'text-zinc-400'}>{tr(k)}</span>
      <span className={strong ? 'text-base font-semibold text-white tabular-nums' : 'text-zinc-200 tabular-nums'}>{v}</span>
    </div>
  );
}

export const toPayload = (lines: EditableLine[], withPrice = true) =>
  lines
    .filter((l) => l.productId && Number(l.quantity) > 0)
    .map((l) => (withPrice ? { productId: l.productId, quantity: l.quantity, unitPrice: l.unitPrice, discountPct: l.discountPct, vatRate: l.vatRate } : { productId: l.productId, quantity: l.quantity }));
