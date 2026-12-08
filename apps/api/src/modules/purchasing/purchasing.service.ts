import { Injectable } from '@nestjs/common';
import { canTransition, dec, documentTotals, lineTotals, PURCHASE_ORDER_TRANSITIONS, type PurchaseOrderStatus } from '@rayza/shared';
import type { GoodsReceiptSchema, PurchaseOrderSchema, SupplierBillSchema, SupplierSchema } from '@rayza/shared';
import type { z } from 'zod';
import { AuditService } from '../../common/audit/audit.service';
import { badRequest, conflict, notFound } from '../../common/http/errors';
import { contains, cursorArgs, toPage, type ListQuery } from '../../common/http/pagination';
import { RequestContext } from '../../common/http/request-context';
import { SequenceService } from '../../common/numbering/sequence.service';
import { PrismaService, type Tx } from '../../common/prisma/prisma.service';
import { vatRateOf } from '../catalog/catalog.service';
import { StockLedgerService } from '../inventory/stock-ledger.service';

const addDays = (d: Date, days: number) => new Date(d.getTime() + days * 86_400_000);

@Injectable()
export class PurchasingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: StockLedgerService,
    private readonly seq: SequenceService,
    private readonly audit: AuditService,
  ) {}

  /* ---------------- suppliers ---------------- */
  async listSuppliers(q: ListQuery) {
    const rows = await this.prisma.supplier.findMany({
      where: q.q ? { OR: [{ name: contains(q.q) }, { code: contains(q.q) }] } : undefined,
      include: { _count: { select: { purchaseOrders: true } } },
      ...cursorArgs(q),
    });
    const balances = await this.prisma.supplierBill.groupBy({
      by: ['supplierId'],
      where: { supplierId: { in: rows.map((r) => r.id) }, status: { in: ['OPEN', 'PARTIALLY_PAID'] } },
      _sum: { total: true, amountPaid: true },
    });
    const due = new Map(balances.map((b) => [b.supplierId, dec(b._sum.total?.toString()).minus(b._sum.amountPaid?.toString() ?? 0).toFixed(3)]));
    return toPage(rows.map((r) => ({ ...r, balance: due.get(r.id) ?? '0.000' })), q);
  }

  async getSupplier(id: string) {
    const s = await this.prisma.supplier.findUnique({
      where: { id },
      include: {
        purchaseOrders: { orderBy: { id: 'desc' }, take: 10 },
        bills: { orderBy: { id: 'desc' }, take: 10 },
      },
    });
    if (!s) throw notFound('Supplier');
    return s;
  }

  saveSupplier(id: string | null, input: z.infer<typeof SupplierSchema>) {
    return this.prisma.tx(async (tx) => {
      const s = id ? await tx.supplier.update({ where: { id }, data: input }) : await tx.supplier.create({ data: input });
      await this.audit.record(tx, { action: id ? 'supplier.updated' : 'supplier.created', entity: 'Supplier', entityId: s.id, summary: `Saved supplier ${s.name}` });
      return s;
    });
  }

  /* ---------------- purchase orders ---------------- */
  async listOrders(q: ListQuery & { supplierId?: string }) {
    const rows = await this.prisma.purchaseOrder.findMany({
      where: {
        ...(q.status ? { status: q.status } : {}),
        ...(q.supplierId ? { supplierId: q.supplierId } : {}),
        ...(q.q ? { OR: [{ number: contains(q.q) }, { supplier: { name: contains(q.q) } }] } : {}),
      },
      include: { supplier: { select: { id: true, name: true } }, _count: { select: { lines: true } } },
      ...cursorArgs(q),
    });
    return toPage(rows, q);
  }

  async getOrder(id: string) {
    const po = await this.prisma.purchaseOrder.findUnique({
      where: { id },
      include: {
        supplier: true,
        lines: { include: { product: { select: { sku: true, name: true, trackBatches: true } } } },
        receipts: { orderBy: { id: 'desc' }, include: { lines: true } },
        bills: true,
      },
    });
    if (!po) throw notFound('Purchase order');
    const warehouse = await this.prisma.warehouse.findUnique({ where: { id: po.warehouseId }, select: { id: true, code: true, name: true } });
    return { ...po, warehouse };
  }

  private async priceLines(tx: Tx, lines: z.infer<typeof PurchaseOrderSchema>['lines']) {
    const products = await tx.product.findMany({ where: { id: { in: lines.map((l) => l.productId) } }, select: { id: true, vatCategory: true, isActive: true } });
    const byId = new Map(products.map((p) => [p.id, p]));
    return lines.map((l) => {
      const p = byId.get(l.productId);
      if (!p?.isActive) throw badRequest('INVALID_PRODUCT', 'One of the products is missing or inactive');
      const vatRate = l.vatRate ?? String(vatRateOf(p.vatCategory));
      const t = lineTotals({ quantity: l.quantity, unitPrice: l.unitPrice, vatRate });
      return { productId: l.productId, quantity: l.quantity, unitPrice: l.unitPrice, vatRate, lineNet: t.net, lineVat: t.vat };
    });
  }

  createOrder(input: z.infer<typeof PurchaseOrderSchema>) {
    return this.prisma.tx(async (tx) => {
      const lines = await this.priceLines(tx, input.lines);
      const totals = documentTotals(lines);
      const number = await this.seq.next(tx, 'PO', input.orderDate);
      const po = await tx.purchaseOrder.create({
        data: {
          number,
          supplierId: input.supplierId,
          warehouseId: input.warehouseId,
          orderDate: input.orderDate,
          expectedDate: input.expectedDate,
          notes: input.notes,
          subtotal: totals.subtotal,
          vatTotal: totals.vatTotal,
          total: totals.total,
          createdById: RequestContext.actorId(),
          lines: { create: lines },
        },
      });
      await this.audit.record(tx, { action: 'po.created', entity: 'PurchaseOrder', entityId: po.id, summary: `Drafted ${number} · OMR ${totals.total}` });
      return po;
    });
  }

  updateOrder(id: string, input: z.infer<typeof PurchaseOrderSchema>) {
    return this.prisma.tx(async (tx) => {
      const po = await this.lock(tx, id);
      if (po.status !== 'DRAFT') throw conflict('INVALID_STATE', 'Only draft purchase orders can be edited');
      const lines = await this.priceLines(tx, input.lines);
      const totals = documentTotals(lines);
      await tx.purchaseOrderLine.deleteMany({ where: { purchaseOrderId: id } });
      const updated = await tx.purchaseOrder.update({
        where: { id },
        data: {
          supplierId: input.supplierId,
          warehouseId: input.warehouseId,
          orderDate: input.orderDate,
          expectedDate: input.expectedDate,
          notes: input.notes,
          subtotal: totals.subtotal,
          vatTotal: totals.vatTotal,
          total: totals.total,
          lines: { create: lines },
        },
      });
      await this.audit.record(tx, { action: 'po.updated', entity: 'PurchaseOrder', entityId: id, summary: `Edited ${po.number}` });
      return updated;
    });
  }

  transition(id: string, to: PurchaseOrderStatus) {
    return this.prisma.tx(async (tx) => {
      const po = await this.lock(tx, id);
      if (!canTransition(PURCHASE_ORDER_TRANSITIONS, po.status as PurchaseOrderStatus, to)) {
        throw conflict('INVALID_TRANSITION', `Cannot move a ${po.status.toLowerCase()} order to ${to.toLowerCase()}`);
      }
      if (to === 'CANCELLED' && po.lines.some((l) => dec(l.receivedQty.toString()).gt(0))) {
        throw conflict('PARTIALLY_RECEIVED', 'Goods were already received on this order');
      }
      const updated = await tx.purchaseOrder.update({
        where: { id },
        data: { status: to, ...(to === 'APPROVED' ? { approvedAt: new Date(), approvedById: RequestContext.actorId() } : {}) },
      });
      await this.audit.record(tx, {
        action: `po.${to.toLowerCase()}`,
        entity: 'PurchaseOrder',
        entityId: id,
        summary: `${to === 'APPROVED' ? 'Approved' : 'Cancelled'} ${po.number}`,
        before: { status: po.status },
        after: { status: to },
      });
      return updated;
    });
  }

  /* ---------------- goods receipts ---------------- */
  async listReceipts(q: ListQuery) {
    const rows = await this.prisma.goodsReceipt.findMany({
      where: q.q ? { OR: [{ number: contains(q.q) }, { purchaseOrder: { number: contains(q.q) } }] } : undefined,
      include: {
        purchaseOrder: { select: { id: true, number: true, supplier: { select: { name: true } } } },
        lines: { select: { quantity: true, unitCost: true } },
      },
      ...cursorArgs(q),
    });
    const whs = new Map((await this.prisma.warehouse.findMany({ select: { id: true, code: true, name: true } })).map((w) => [w.id, w]));
    return toPage(
      rows.map(({ lines, ...r }) => ({
        ...r,
        warehouse: whs.get(r.warehouseId),
        lineCount: lines.length,
        units: lines.reduce((s, l) => s.plus(l.quantity.toString()), dec(0)).toFixed(3),
        value: lines.reduce((s, l) => s.plus(dec(l.quantity.toString()).mul(l.unitCost.toString())), dec(0)).toFixed(3),
      })),
      q,
    );
  }

  receive(input: z.infer<typeof GoodsReceiptSchema>) {
    return this.prisma.tx(async (tx) => {
      const po = await this.lock(tx, input.purchaseOrderId);
      if (!['APPROVED', 'PARTIALLY_RECEIVED'].includes(po.status)) {
        throw conflict('INVALID_STATE', 'Approve the purchase order before receiving goods');
      }
      const byLine = new Map(po.lines.map((l) => [l.id, l]));
      for (const r of input.lines) {
        const line = byLine.get(r.purchaseOrderLineId);
        if (!line) throw badRequest('INVALID_LINE', 'Line does not belong to this order');
        const open = dec(line.quantity.toString()).minus(line.receivedQty.toString());
        if (dec(r.quantity).gt(open)) {
          throw badRequest('OVER_RECEIPT', `Receiving more than ordered (open quantity ${open.toFixed(3)})`, { lineId: line.id });
        }
      }
      const number = await this.seq.next(tx, 'GRN');
      const grn = await tx.goodsReceipt.create({
        data: { number, purchaseOrderId: po.id, warehouseId: po.warehouseId, note: input.note, receivedById: RequestContext.actorId() },
      });
      await this.ledger.post(
        tx,
        input.lines.map((r) => {
          const line = byLine.get(r.purchaseOrderLineId)!;
          return {
            productId: line.productId,
            warehouseId: po.warehouseId,
            quantity: r.quantity,
            unitCost: line.unitPrice.toString(),
            type: 'RECEIPT' as const,
            refType: 'GoodsReceipt',
            refId: grn.id,
            refNumber: number,
            batchCode: r.batchCode,
            expiryDate: r.expiryDate,
          };
        }),
      );
      for (const r of input.lines) {
        const line = byLine.get(r.purchaseOrderLineId)!;
        await tx.purchaseOrderLine.update({ where: { id: line.id }, data: { receivedQty: { increment: r.quantity } } });
        await tx.goodsReceiptLine.create({
          data: {
            receiptId: grn.id,
            purchaseOrderLineId: line.id,
            productId: line.productId,
            quantity: r.quantity,
            unitCost: line.unitPrice,
            batchCode: r.batchCode,
            expiryDate: r.expiryDate,
          },
        });
      }
      const fresh = await tx.purchaseOrderLine.findMany({ where: { purchaseOrderId: po.id } });
      const complete = fresh.every((l) => dec(l.receivedQty.toString()).gte(l.quantity.toString()));
      await tx.purchaseOrder.update({ where: { id: po.id }, data: { status: complete ? 'RECEIVED' : 'PARTIALLY_RECEIVED' } });
      await this.audit.record(tx, {
        action: 'receipt.posted',
        entity: 'GoodsReceipt',
        entityId: grn.id,
        summary: `Received ${number} on ${po.number} (${input.lines.length} lines)`,
      });
      return grn;
    });
  }

  /* ---------------- supplier bills ---------------- */
  async listBills(q: ListQuery) {
    const rows = await this.prisma.supplierBill.findMany({
      where: {
        ...(q.status ? { status: q.status } : {}),
        ...(q.q ? { OR: [{ number: contains(q.q) }, { supplierReference: contains(q.q) }, { supplier: { name: contains(q.q) } }] } : {}),
      },
      include: { supplier: { select: { id: true, name: true } }, purchaseOrder: { select: { id: true, number: true } } },
      ...cursorArgs(q),
    });
    return toPage(rows, q);
  }

  /** Bill what has been received and not yet billed on a purchase order. */
  createBill(input: z.infer<typeof SupplierBillSchema>) {
    return this.prisma.tx(async (tx) => {
      const po = await this.lock(tx, input.purchaseOrderId);
      if (!['PARTIALLY_RECEIVED', 'RECEIVED'].includes(po.status)) {
        throw conflict('NOTHING_RECEIVED', 'Receive goods before recording the supplier bill');
      }
      const billed = await tx.supplierBill.aggregate({ where: { purchaseOrderId: po.id, status: { not: 'VOID' } }, _sum: { subtotal: true } });
      const lines = po.lines.map((l) => ({ quantity: l.receivedQty.toString(), unitPrice: l.unitPrice.toString(), vatRate: l.vatRate.toString() }));
      const received = documentTotals(lines);
      const alreadyBilled = dec(billed._sum.subtotal?.toString());
      if (alreadyBilled.gte(received.subtotal)) throw conflict('ALREADY_BILLED', 'Everything received on this order is already billed');
      const ratio = dec(received.subtotal).minus(alreadyBilled).div(received.subtotal);
      const subtotal = dec(received.subtotal).mul(ratio).toFixed(3);
      const vatTotal = dec(received.vatTotal).mul(ratio).toFixed(3);
      const supplier = await tx.supplier.findUniqueOrThrow({ where: { id: po.supplierId } });
      const number = await this.seq.next(tx, 'BILL', input.issueDate);
      const bill = await tx.supplierBill.create({
        data: {
          number,
          supplierReference: input.supplierReference,
          supplierId: po.supplierId,
          purchaseOrderId: po.id,
          issueDate: input.issueDate,
          dueDate: input.dueDate ?? addDays(input.issueDate, supplier.paymentTermsDays),
          subtotal,
          vatTotal,
          total: dec(subtotal).plus(vatTotal).toFixed(3),
        },
      });
      await this.audit.record(tx, {
        action: 'bill.recorded',
        entity: 'SupplierBill',
        entityId: bill.id,
        summary: `Recorded ${number} (${input.supplierReference}) · OMR ${bill.total.toString()}`,
      });
      return bill;
    });
  }

  private async lock(tx: Tx, id: string) {
    const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "PurchaseOrder" WHERE id = ${id}::uuid FOR UPDATE`;
    if (!rows[0]) throw notFound('Purchase order');
    return tx.purchaseOrder.findUniqueOrThrow({ where: { id }, include: { lines: true } });
  }
}
