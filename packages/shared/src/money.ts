import Decimal from 'decimal.js';

/** Omani rial has 3 minor-unit digits (1 OMR = 1000 baisa). */
export const CURRENCY = 'OMR';
export const MONEY_DP = 3;
export const QTY_DP = 3;

export const VAT_RATES = { standard: 5, zero: 0, exempt: 0 } as const;
export type VatCategory = keyof typeof VAT_RATES;

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

export type Numeric = Decimal.Value;

export const dec = (v: Numeric | null | undefined): Decimal => new Decimal(v ?? 0);
export const money = (v: Numeric): string => dec(v).toDecimalPlaces(MONEY_DP).toFixed(MONEY_DP);
export const qty = (v: Numeric): string => dec(v).toDecimalPlaces(QTY_DP).toFixed(QTY_DP);

export interface LineInput {
  quantity: Numeric;
  unitPrice: Numeric;
  discountPct?: Numeric;
  vatRate: Numeric;
}

export interface LineTotals {
  net: string;
  vat: string;
  gross: string;
}

/**
 * VAT is computed and rounded per line, then summed. That matches how Oman Tax Authority
 * examples present tax invoices and keeps every printed line reconcilable.
 */
export function lineTotals(line: LineInput): LineTotals {
  const gross = dec(line.quantity).mul(line.unitPrice);
  const discount = gross.mul(dec(line.discountPct)).div(100);
  const net = gross.minus(discount).toDecimalPlaces(MONEY_DP);
  const vat = net.mul(dec(line.vatRate)).div(100).toDecimalPlaces(MONEY_DP);
  return { net: money(net), vat: money(vat), gross: money(net.plus(vat)) };
}

export interface DocumentTotals {
  subtotal: string;
  vatTotal: string;
  total: string;
  /** VAT breakdown by rate, required on a tax invoice. */
  vatBreakdown: { rate: string; taxable: string; vat: string }[];
}

export function documentTotals(lines: LineInput[]): DocumentTotals {
  let subtotal = dec(0);
  let vatTotal = dec(0);
  const byRate = new Map<string, { taxable: Decimal; vat: Decimal }>();
  for (const line of lines) {
    const t = lineTotals(line);
    subtotal = subtotal.plus(t.net);
    vatTotal = vatTotal.plus(t.vat);
    const key = dec(line.vatRate).toFixed(2);
    const bucket = byRate.get(key) ?? { taxable: dec(0), vat: dec(0) };
    bucket.taxable = bucket.taxable.plus(t.net);
    bucket.vat = bucket.vat.plus(t.vat);
    byRate.set(key, bucket);
  }
  return {
    subtotal: money(subtotal),
    vatTotal: money(vatTotal),
    total: money(subtotal.plus(vatTotal)),
    vatBreakdown: [...byRate.entries()]
      .sort(([a], [b]) => Number(b) - Number(a))
      .map(([rate, v]) => ({ rate, taxable: money(v.taxable), vat: money(v.vat) })),
  };
}

/** Weighted average cost after receiving `inQty` at `inCost` into a balance of `onHand` at `avg`. */
export function weightedAverageCost(
  onHand: Numeric,
  avgCost: Numeric,
  inQty: Numeric,
  inCost: Numeric,
): string {
  const oldQty = Decimal.max(dec(onHand), 0);
  const newQty = oldQty.plus(inQty);
  if (newQty.lte(0)) return money(inCost);
  const value = oldQty.mul(avgCost).plus(dec(inQty).mul(inCost));
  return value.div(newQty).toDecimalPlaces(4).toFixed(4);
}

export function formatMoney(v: Numeric, currency = CURRENCY): string {
  const n = dec(v).toNumber();
  return `${currency} ${n.toLocaleString('en-US', {
    minimumFractionDigits: MONEY_DP,
    maximumFractionDigits: MONEY_DP,
  })}`;
}

export function formatCompact(v: Numeric): string {
  return Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }).format(
    dec(v).toNumber(),
  );
}

export { Decimal };
