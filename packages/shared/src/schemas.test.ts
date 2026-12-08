import { describe, expect, it } from 'vitest';
import { PaymentSchema, TransferSchema, zPassword } from './schemas';

const id = '7d0c2f4e-1b1a-4c55-9a77-1f5b0d9a2e11';
const id2 = '8e1d3a5f-2c2b-4d66-8b88-2a6c1e0b3f22';

describe('schemas', () => {
  it('rejects weak passwords', () => {
    expect(zPassword.safeParse('short').success).toBe(false);
    expect(zPassword.safeParse('Long-enough-pass1').success).toBe(true);
  });

  it('rejects a transfer to the same warehouse', () => {
    const r = TransferSchema.safeParse({
      fromWarehouseId: id,
      toWarehouseId: id,
      lines: [{ productId: id2, quantity: '1' }],
    });
    expect(r.success).toBe(false);
  });

  it('requires an invoice for incoming payments', () => {
    const base = { direction: 'IN', amount: '10', method: 'CASH', paidAt: '2026-01-01' };
    expect(PaymentSchema.safeParse(base).success).toBe(false);
    expect(PaymentSchema.safeParse({ ...base, invoiceId: id }).success).toBe(true);
  });
});
