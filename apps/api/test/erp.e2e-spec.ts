import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp, ORIGIN, resetDb, signIn, today } from './harness';
import type { PrismaService } from '../src/common/prisma/prisma.service';

/**
 * End-to-end against a real Postgres: security boundaries first, then the money paths
 * (procure-to-pay and order-to-cash) with the invariants that matter for an ERP.
 */
describe('Rayza API (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let admin: Awaited<ReturnType<typeof signIn>>;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    ({ app, prisma } = await createApp());
    await resetDb(prisma);
    admin = await signIn(app, 'admin@test.local');
  });
  afterAll(async () => app?.close());

  describe('security', () => {
    it('rejects bad credentials with a generic 401', async () => {
      const res = await request(app.getHttpServer()).post('/api/v1/auth/login').set('Origin', ORIGIN).send({ email: 'admin@test.local', password: 'wrong-password-123' });
      expect(res.status).toBe(401);
      expect(res.headers['content-type']).toContain('application/problem+json');
    });

    it('requires a session for API reads', async () => {
      await request(app.getHttpServer()).get('/api/v1/products').expect(401);
    });

    it('sets httpOnly, SameSite=Strict session cookies', async () => {
      const res = await request(app.getHttpServer()).post('/api/v1/auth/login').set('Origin', ORIGIN).send({ email: 'viewer@test.local', password: 'Correct-Horse-Battery-9' }).expect(200);
      const at = ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith('rayza_at='))!;
      expect(at).toMatch(/HttpOnly/i);
      expect(at).toMatch(/SameSite=Strict/i);
    });

    it('blocks writes without the CSRF header', async () => {
      await admin.agent.post('/api/v1/units').set('Origin', ORIGIN).send({ code: 'PCS', name: 'Piece' }).expect(403);
    });

    it('blocks cross-origin writes', async () => {
      await admin.post('/units', { code: 'PCS', name: 'Piece' }).set('Origin', 'https://evil.example').expect(403);
    });

    it('enforces permissions per route', async () => {
      const viewer = await signIn(app, 'viewer@test.local');
      await viewer.get('/products').expect(200);
      await viewer.post('/units', { code: 'BOX', name: 'Box' }).expect(403);
      await viewer.get('/payments').expect(403);
    });

    it('validates input and reports problems as RFC 9457 JSON', async () => {
      const res = await admin.post('/units', { code: '', name: '' });
      expect(res.status).toBe(400);
      expect(res.body).toMatchObject({ status: 400 });
    });
  });

  describe('master data', () => {
    it('creates warehouse, unit, products and parties', async () => {
      ids.wh = (await admin.post('/warehouses', { code: 'MCT', name: 'Muscat' }).expect(201)).body.id;
      ids.unit = (await admin.post('/units', { code: 'PCS', name: 'Piece' }).expect(201)).body.id;
      ids.rice = (await admin.post('/products', { sku: 'RICE-10', name: 'Rice 10kg', unitId: ids.unit, costPrice: '8.000', salePrice: '10.000', vatCategory: 'zero' }).expect(201)).body.id;
      ids.oil = (await admin.post('/products', { sku: 'OIL-1', name: 'Oil 1L', unitId: ids.unit, costPrice: '1.000', salePrice: '1.500', vatCategory: 'standard' }).expect(201)).body.id;
      ids.supplier = (await admin.post('/suppliers', { code: 'SUP1', name: 'Supplier One' }).expect(201)).body.id;
      ids.customer = (await admin.post('/customers', { code: 'CUS1', name: 'Customer One', creditLimit: '0' }).expect(201)).body.id;
    });
  });

  describe('procure to pay', () => {
    it('receives goods at weighted average cost', async () => {
      const po = await admin.post('/purchase-orders', {
        supplierId: ids.supplier, warehouseId: ids.wh, orderDate: today(),
        lines: [{ productId: ids.rice, quantity: '100', unitPrice: '8.000' }, { productId: ids.oil, quantity: '200', unitPrice: '1.000' }],
      }).expect(201);
      ids.po = po.body.id;
      await admin.post(`/purchase-orders/${ids.po}/approve`).expect(201);
      const detail = (await admin.get(`/purchase-orders/${ids.po}`).expect(200)).body;
      await admin.post('/goods-receipts', { purchaseOrderId: ids.po, lines: detail.lines.map((l: { id: string; productId: string; quantity: string }) => ({ purchaseOrderLineId: l.id, quantity: l.productId === ids.rice ? '100' : l.quantity })) }).expect(201);

      // Second order at a higher price moves the average: (100*8 + 100*10) / 200 = 9.000
      const po2 = (await admin.post('/purchase-orders', { supplierId: ids.supplier, warehouseId: ids.wh, orderDate: today(), lines: [{ productId: ids.rice, quantity: '100', unitPrice: '10.000' }] }).expect(201)).body;
      await admin.post(`/purchase-orders/${po2.id}/approve`).expect(201);
      const l2 = (await admin.get(`/purchase-orders/${po2.id}`)).body.lines[0];
      await admin.post('/goods-receipts', { purchaseOrderId: po2.id, lines: [{ purchaseOrderLineId: l2.id, quantity: '100' }] }).expect(201);

      const level = await prisma.stockLevel.findFirstOrThrow({ where: { productId: ids.rice, warehouseId: ids.wh } });
      expect(level.onHand.toString()).toBe('200');
      expect(Number(level.avgCost)).toBeCloseTo(9, 4);
    });

    it('bills what was received and refuses overpayment', async () => {
      const bill = (await admin.post('/supplier-bills', { purchaseOrderId: ids.po, supplierReference: 'S-001', issueDate: today() }).expect(201)).body;
      expect(Number(bill.total)).toBe(1010); // 800 + 200 + 5% VAT on oil (10.000)
      await admin.post('/payments', { direction: 'OUT', billId: bill.id, amount: '2000.000', method: 'BANK_TRANSFER', paidAt: today() }).expect(422);
      await admin.post('/payments', { direction: 'OUT', billId: bill.id, amount: '1010.000', method: 'BANK_TRANSFER', paidAt: today() }).expect(201);
      expect((await prisma.supplierBill.findUniqueOrThrow({ where: { id: bill.id } })).status).toBe('PAID');
    });
  });

  describe('order to cash', () => {
    it('reserves on confirm, delivers, then issues a gap-free tax invoice', async () => {
      const so = (await admin.post('/sales-orders', {
        customerId: ids.customer, warehouseId: ids.wh, orderDate: today(),
        lines: [{ productId: ids.rice, quantity: '10', unitPrice: '10.000' }, { productId: ids.oil, quantity: '20', unitPrice: '1.500' }],
      }).expect(201)).body;
      ids.so = so.id;
      await admin.post(`/sales-orders/${so.id}/confirm`).expect(201);
      const reserved = await prisma.stockLevel.findFirstOrThrow({ where: { productId: ids.rice, warehouseId: ids.wh } });
      expect(reserved.reserved.toString()).toBe('10');

      const lines = (await admin.get(`/sales-orders/${so.id}`)).body.lines as { id: string; quantity: string }[];
      await admin.post('/deliveries', { salesOrderId: so.id, lines: lines.map((l) => ({ salesOrderLineId: l.id, quantity: l.quantity })) }).expect(201);
      const inv = (await admin.post('/invoices', { salesOrderId: so.id }).expect(201)).body;
      ids.invoice = inv.id;
      expect(inv.number).toMatch(/^INV-\d{4}-00001$/);
      // Rice is zero-rated, oil is 5%: 100.000 + 30.000 + 1.500 VAT
      expect(Number(inv.subtotal)).toBe(130);
      expect(Number(inv.vatTotal)).toBe(1.5);
      expect(Number(inv.total)).toBe(131.5);
      // Cost of sales is captured at delivery cost (avg 9.000 for rice, 1.000 for oil)
      expect(Number(inv.costTotal)).toBeCloseTo(110, 3);
    });

    it('refuses to sell stock that is not there', async () => {
      const so = (await admin.post('/sales-orders', { customerId: ids.customer, warehouseId: ids.wh, orderDate: today(), lines: [{ productId: ids.rice, quantity: '100000', unitPrice: '10.000' }] }).expect(201)).body;
      const res = await admin.post(`/sales-orders/${so.id}/confirm`);
      expect(res.status).toBe(422);
      expect(res.headers['content-type']).toContain('application/problem+json');
    });

    it('replays an idempotent payment instead of charging twice', async () => {
      const body = { direction: 'IN', invoiceId: ids.invoice, amount: '50.000', method: 'CASH', paidAt: today() };
      const key = 'test-key-0000000001';
      const first = await admin.post('/payments', body, key).expect(201);
      const second = await admin.post('/payments', body, key).expect(201);
      expect(second.headers['idempotent-replay']).toBe('true');
      expect(second.body.id).toBe(first.body.id);
      await admin.post('/payments', { ...body, amount: '51.000' }, key).expect(422);
      expect(await prisma.payment.count({ where: { invoiceId: ids.invoice } })).toBe(1);
    });

    it('tracks receivables and the VAT return', async () => {
      const ar = (await admin.get('/receivables').expect(200)).body;
      expect(ar.totals.total).toBe('81.500');
      const vat = (await admin.get(`/vat-return?from=${today()}&to=${today()}`).expect(200)).body;
      expect(vat.boxes.outputVat).toBe('1.500');
      expect(vat.boxes.inputVat).toBe('10.000');
      expect(vat.boxes.netVatPayable).toBe('-8.500');
    });
  });

  describe('ledger integrity', () => {
    it('keeps an append-only stock ledger enforced by the database', async () => {
      await expect(prisma.$executeRawUnsafe('UPDATE "StockMovement" SET quantity = 0')).rejects.toThrow();
      await expect(prisma.$executeRawUnsafe('DELETE FROM "AuditLog"')).rejects.toThrow();
    });

    it('has an intact audit hash chain covering every change', async () => {
      const res = (await admin.get('/audit/verify').expect(200)).body;
      expect(res.ok).toBe(true);
      expect(res.checked).toBeGreaterThan(10);
    });

    it('answers questions through read-only tools (fake LLM provider)', async () => {
      const res = (await admin.post('/assistant/ask', { question: 'What is running low on stock?' }).expect(200)).body;
      expect(res.provider).toBe('fake');
      expect(res.tools.length).toBeGreaterThan(0);
    });
  });
});
