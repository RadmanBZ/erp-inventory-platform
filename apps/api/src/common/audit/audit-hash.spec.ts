import { auditHash } from './audit.service';

const base = {
  action: 'product.updated',
  entity: 'Product',
  entityId: '0190-a',
  actorId: '0190-u',
  createdAt: new Date('2026-12-01T10:00:00.000Z'),
};

describe('auditHash', () => {
  it('is stable regardless of JSON key order (jsonb reorders keys on read)', () => {
    const a = auditHash(null, { ...base, before: { name: 'Rice', price: '1.000' }, after: { price: '1.100', name: 'Rice' } });
    const b = auditHash(null, { ...base, before: { price: '1.000', name: 'Rice' }, after: { name: 'Rice', price: '1.100' } });
    expect(a).toBe(b);
  });

  it('chains: any change to the previous hash or the row changes the hash', () => {
    const row = { ...base, before: null, after: { name: 'Rice' } };
    const h1 = auditHash(null, row);
    expect(auditHash(h1, row)).not.toBe(h1);
    expect(auditHash(null, { ...row, after: { name: 'Rice!' } })).not.toBe(h1);
    expect(h1).toMatch(/^[0-9a-f]{64}$/);
  });
});
