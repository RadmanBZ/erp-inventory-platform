import { describe, expect, it } from 'vitest';
import { documentTotals, lineTotals, weightedAverageCost } from './money';

describe('lineTotals', () => {
  it('rounds VAT per line to 3 decimals (baisa)', () => {
    expect(lineTotals({ quantity: 3, unitPrice: '1.333', vatRate: 5 })).toEqual({
      net: '3.999',
      vat: '0.200',
      gross: '4.199',
    });
  });

  it('applies discount before VAT', () => {
    expect(lineTotals({ quantity: 10, unitPrice: '2', discountPct: 10, vatRate: 5 })).toEqual({
      net: '18.000',
      vat: '0.900',
      gross: '18.900',
    });
  });
});

describe('documentTotals', () => {
  it('sums lines and groups VAT by rate', () => {
    const t = documentTotals([
      { quantity: 2, unitPrice: '5.250', vatRate: 5 },
      { quantity: 1, unitPrice: '3.000', vatRate: 0 },
    ]);
    expect(t.subtotal).toBe('13.500');
    expect(t.vatTotal).toBe('0.525');
    expect(t.total).toBe('14.025');
    expect(t.vatBreakdown).toEqual([
      { rate: '5.00', taxable: '10.500', vat: '0.525' },
      { rate: '0.00', taxable: '3.000', vat: '0.000' },
    ]);
  });
});

describe('weightedAverageCost', () => {
  it('blends old and new cost by quantity', () => {
    expect(weightedAverageCost(10, '2.000', 30, '3.000')).toBe('2.7500');
  });
  it('ignores a negative balance when blending', () => {
    expect(weightedAverageCost(-5, '9.000', 10, '1.000')).toBe('1.0000');
  });
});
