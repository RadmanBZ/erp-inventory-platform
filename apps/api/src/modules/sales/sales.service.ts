import { Injectable } from '@nestjs/common';
import {
  canTransition,
  dec,
  documentTotals,
  lineTotals,
  SALES_ORDER_TRANSITIONS,
  type SalesOrderStatus,
} from '@rayza/shared';
import type {
  CreditNoteSchema,
  CustomerSchema,
  DeliverySchema,
  DocLineSchema,
  InvoiceFromOrderSchema,
  QuotationSchema,
  SalesOrderSchema,
} from '@rayza/shared';
import type { z } from 'zod';
import { AuditService } from '../../common/audit/audit.service';
import { badRequest, conflict, notFound } from '../../common/http/errors';
import { contains, cursorArgs, toPage, type ListQuery } from '../../common/http/pagination';
import { RequestContext } from '../../common/http/request-context';
import { SequenceService } from '../../common/numbering/sequence.service';
import { PrismaService, type Tx } from '../../common/prisma/prisma.service';
import { CatalogService } from '../catalog/catalog.service';
import { StockLedgerService } from '../inventory/stock-ledger.service';
import { CRM_ORDER_TOPIC, OutboxService, type CrmOrderPayload } from '../integrations/outbox.service';

type DocLine = z.infer<typeof DocLineSchema>;
const addDays = (d: Date, days: number) => new Date(d.getTime() + days * 86_400_000);
const OPEN_INVOICE = ['ISSUED', 'PARTIALLY_PAID'];

@Injectable()
export class SalesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: StockLedgerService,
    private readonly catalog: CatalogService,
    private readonly seq: SequenceService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  /* ================================================================ customers */
  async listCustomers(q: ListQuery) {
    const rows = await this.prisma.customer.findMany({
      where: q.q ? { OR: [{ name: contains(q.q) }, { code: contains(q.q) }, { email: contains(q.q) }] } : undefined,
      include: { priceList: { select: { id: true, name: true } } },
      ...cursorArgs(q),
    });
    const balances = await this.balances(rows.map((r) => r.id));
    return toPage(rows.map((r) => ({ ...r, ...(balances.get(r.id) ?? { balance: '0.000', overdue: '0.000' }) })), q);
  }

  async getCustomer(id: string) {
    const c = await this.prisma.customer.findUnique({
      where: { id },
      include: {
        priceList: true,
        salesOrders: { orderBy: { id: 'desc' }, take: 10 },
        invoices: { orderBy: { id: 'desc' }, take: 10 },
      },
    });
    if (!c) throw notFound('Customer');
    const revenue = await this.prisma.$queryRaw<{ month: string; revenue: string }[]>`
      SELECT to_char(date_trunc('month', "issueDate"), 'YYYY-MM') AS month, SUM(subtotal)::text AS revenue
      FROM "Invoice" WHERE "customerId" = ${id}::uuid AND status <> 'VOID' AND "issueDate" > now() - interval '12 months'
      GROUP BY 1 ORDER BY 1`;
    return { ...c, ...((await this.balances([id])).get(id) ?? { balance: '0.000', overdue: '0.000' }), revenue };
  }

  saveCustomer(id: string | null, input: z.infer<typeof CustomerSchema>) {
    return this.prisma.tx(async (tx) => {
      const c = id ? await tx.customer.update({ where: { id }, data: input }) : await tx.customer.create({ data: input });
      await this.audit.record(tx, { action: id ? 'customer.updated' : 'customer.created', entity: 'Customer', entityId: c.id, summary: `Saved customer ${c.name}` });
      return c;
    });
  }

  private async balances(ids: string[]) {
    if (!ids.length) return new Map<string, { balance: string; overdue: string }>();
    const rows = await this.prisma.$queryRaw<{ customerId: string; balance: string; overdue: string }[]>`
      SELECT "customerId",
             SUM(total - "amountPaid" - "amountCredited")::text AS balance,
             COALESCE(SUM(total - "amountPaid" - "amountCredited") FILTER (WHERE "dueDate" < current_date), 0)::text AS overdue
      FROM "Invoice" WHERE status IN ('ISSUED', 'PARTIALLY_PAID') AND "customerId" = ANY(${ids}::uuid[])
      GROUP BY "customerId"`;
    return new Map(rows.map((r) => [r.customerId, { balance: dec(r.balance).toFixed(3), overdue: dec(r.overdue).toFixed(3) }]));
  }

  /* ================================================================ pricing */
  private async priceLines(customerId: string, lines: DocLine[]) {
    const prices = await this.catalog.priceFor(lines.map((l) => l.productId), customerId);
    return lines.map((l) => {
      const p = prices.get(l.productId);
      if (!p) throw badRequest('INVALID_PRODUCT', 'One of the products does not exist');
      const vatRate = l.vatRate ?? p.vatRate;
      const t = lineTotals({ quantity: l.quantity, unitPrice: l.unitPrice, discountPct: l.discountPct, vatRate });
      return {
        productId: l.productId,
        quantity: l.quantity,
        unitPrice: l.unitPrice,
        discountPct: l.discountPct ?? '0',
        vatRate,
        lineNet: t.net,
        lineVat: t.vat,
      };
    });
  }

  /* ================================================================ quotations */
  async listQuotations(q: ListQuery) {
    const rows = await this.prisma.quotation.findMany({
      where: {
        ...(q.status ? { status: q.status } : {}),
        ...(q.q ? { OR: [{ number: contains(q.q) }, { customer: { name: contains(q.q) } }] } : {}),
      },
      include: { customer: { select: { id: true, name: true } }, _count: { select: { lines: true } } },
      ...cursorArgs(q),
    });
    return toPage(rows, q);
  }

  async getQuotation(id: string) {
    const qt = await this.prisma.quotation.findUnique({
      where: { id },
      include: { customer: true, lines: { include: { product: { select: { sku: true, name: true } } } } },
    });
    if (!qt) throw notFound('Quotation');
    return qt;
  }

  createQuotation(input: z.infer<typeof QuotationSchema>) {
    return this.prisma.tx(async (tx) => {
      const lines = await this.priceLines(input.customerId, input.lines);
      const t = documentTotals(lines);
      const number = await this.seq.next(tx, 'QT');
      const qt = await tx.quotation.create({
        data: {
          number,
          customerId: input.customerId,
          validUntil: input.validUntil,
          notes: input.notes,
          subtotal: t.subtotal,
          vatTotal: t.vatTotal,
          total: t.total,
          createdById: RequestContext.actorId(),
          lines: { create: lines },
        },
      });
      await this.audit.record(tx, { action: 'quotation.created', entity: 'Quotation', entityId: qt.id, summary: `Drafted ${number} · OMR ${t.total}` });
      return qt;
    });
  }

  setQuotationStatus(id: string, status: 'SENT' | 'REJECTED') {
    return this.prisma.tx(async (tx) => {
      const qt = await tx.quotation.findUnique({ where: { id } });
      if (!qt) throw notFound('Quotation');
      const allowed = status === 'SENT' ? ['DRAFT'] : ['DRAFT', 'SENT'];
      if (!allowed.includes(qt.status)) throw conflict('INVALID_TRANSITION', `Quotation is ${qt.status.toLowerCase()}`);
      const updated = await tx.quotation.update({ where: { id }, data: { status } });
      await this.audit.record(tx, { action: `quotation.${status.toLowerCase()}`, entity: 'Quotation', entityId: id, summary: `Marked ${qt.number} as ${status.toLowerCase()}` });
      return updated;
    });
  }

  /** Accept a quotation and turn it into a draft sales order with the same prices. */
  convertQuotation(id: string, warehouseId: string) {
    return this.prisma.tx(async (tx) => {
      const qt = await tx.quotation.findUnique({ where: { id }, include: { lines: true } });
      if (!qt) throw notFound('Quotation');
      if (!['DRAFT', 'SENT'].includes(qt.status)) throw conflict('INVALID_TRANSITION', `Quotation is ${qt.status.toLowerCase()}`);
      if (qt.validUntil < new Date(new Date().toDateString())) throw conflict('EXPIRED', 'This quotation has expired');
      const number = await this.seq.next(tx, 'SO');
      const so = await tx.salesOrder.create({
        data: {
          number,
          customerId: qt.customerId,
          warehouseId,
          orderDate: new Date(),
          notes: qt.notes,
          subtotal: qt.subtotal,
          vatTotal: qt.vatTotal,
          total: qt.total,
          createdById: RequestContext.actorId(),
          lines: {
            create: qt.lines.map((l) => ({
              productId: l.productId,
              quantity: l.quantity,
              unitPrice: l.unitPrice,
              discountPct: l.discountPct,
              vatRate: l.vatRate,
              lineNet: l.lineNet,
              lineVat: l.lineVat,
            })),
          },
        },
      });
      await tx.quotation.update({ where: { id }, data: { status: 'ACCEPTED', salesOrderId: so.id } });
      await this.audit.record(tx, { action: 'quotation.accepted', entity: 'Quotation', entityId: id, summary: `Converted ${qt.number} into ${number}` });
      return so;
    });
  }

  /* ================================================================ sales orders */
  async listOrders(q: ListQuery & { customerId?: string }) {
    const rows = await this.prisma.salesOrder.findMany({
      where: {
        ...(q.status ? { status: q.status } : {}),
        ...(q.customerId ? { customerId: q.customerId } : {}),
        ...(q.q ? { OR: [{ number: contains(q.q) }, { customer: { name: contains(q.q) } }] } : {}),
      },
      include: { customer: { select: { id: true, name: true } }, _count: { select: { lines: true } } },
      ...cursorArgs(q),
    });
    return toPage(rows, q);
  }

  async getOrder(id: string) {
    const so = await this.prisma.salesOrder.findUnique({
      where: { id },
      include: {
        customer: true,
        lines: { include: { product: { select: { sku: true, name: true } } } },
        deliveries: { orderBy: { id: 'desc' }, include: { lines: true } },
        invoices: { orderBy: { id: 'desc' }, select: { id: true, number: true, status: true, total: true, issueDate: true } },
      },
    });
    if (!so) throw notFound('Sales order');
    const [warehouse, stock] = await Promise.all([
      this.prisma.warehouse.findUnique({ where: { id: so.warehouseId }, select: { id: true, code: true, name: true } }),
      this.prisma.stockLevel.findMany({ where: { warehouseId: so.warehouseId, productId: { in: so.lines.map((l) => l.productId) } } }),
    ]);
    const avail = new Map(stock.map((s) => [s.productId, dec(s.onHand.toString()).minus(s.reserved.toString()).toFixed(3)]));
    return { ...so, warehouse, lines: so.lines.map((l) => ({ ...l, available: avail.get(l.productId) ?? '0.000' })) };
  }

  createOrder(input: z.infer<typeof SalesOrderSchema>) {
    return this.prisma.tx(async (tx) => {
      const lines = await this.priceLines(input.customerId, input.lines);
      const t = documentTotals(lines);
      const number = await this.seq.next(tx, 'SO', input.orderDate);
      const so = await tx.salesOrder.create({
        data: {
          number,
          customerId: input.customerId,
          warehouseId: input.warehouseId,
          orderDate: input.orderDate,
          requestedDate: input.requestedDate,
          notes: input.notes,
          subtotal: t.subtotal,
          vatTotal: t.vatTotal,
          total: t.total,
          createdById: RequestContext.actorId(),
          lines: { create: lines },
        },
      });
      await this.audit.record(tx, { action: 'so.created', entity: 'SalesOrder', entityId: so.id, summary: `Drafted ${number} · OMR ${t.total}` });
      return so;
    });
  }

  updateOrder(id: string, input: z.infer<typeof SalesOrderSchema>) {
    return this.prisma.tx(async (tx) => {
      const so = await this.lockOrder(tx, id);
      if (so.status !== 'DRAFT') throw conflict('INVALID_STATE', 'Only draft orders can be edited');
      const lines = await this.priceLines(input.customerId, input.lines);
      const t = documentTotals(lines);
      await tx.salesOrderLine.deleteMany({ where: { salesOrderId: id } });
      const updated = await tx.salesOrder.update({
        where: { id },
        data: {
          customerId: input.customerId,
          warehouseId: input.warehouseId,
          orderDate: input.orderDate,
          requestedDate: input.requestedDate,
          notes: input.notes,
          subtotal: t.subtotal,
          vatTotal: t.vatTotal,
          total: t.total,
          lines: { create: lines },
        },
      });
      await this.audit.record(tx, { action: 'so.updated', entity: 'SalesOrder', entityId: id, summary: `Edited ${so.number}` });
      return updated;
    });
  }

  /** DRAFT → CONFIRMED: checks credit limit, reserves stock and notifies the CRM. */
  confirmOrder(id: string) {
    return this.prisma.tx(async (tx) => {
      const so = await this.lockOrder(tx, id);
      this.assertTransition(so.status, 'CONFIRMED');
      const customer = await tx.customer.findUniqueOrThrow({ where: { id: so.customerId } });
      if (dec(customer.creditLimit.toString()).gt(0)) {
        const open = await tx.$queryRaw<{ balance: string | null }[]>`
          SELECT SUM(total - "amountPaid" - "amountCredited")::text AS balance FROM "Invoice"
          WHERE "customerId" = ${so.customerId}::uuid AND status IN ('ISSUED','PARTIALLY_PAID')`;
        const exposure = dec(open[0]?.balance ?? 0).plus(so.total.toString());
        if (exposure.gt(customer.creditLimit.toString())) {
          throw conflict('CREDIT_LIMIT', `Order would exceed ${customer.name}'s credit limit of OMR ${customer.creditLimit.toFixed(3)}`, {
            exposure: exposure.toFixed(3),
          });
        }
      }
      await this.ledger.reserve(
        tx,
        so.lines.map((l) => ({ productId: l.productId, warehouseId: so.warehouseId, delta: l.quantity.toString() })),
        { check: true },
      );
      const updated = await tx.salesOrder.update({ where: { id }, data: { status: 'CONFIRMED', confirmedAt: new Date() } });
      await this.syncCrm(tx, updated);
      await this.audit.record(tx, { action: 'so.confirmed', entity: 'SalesOrder', entityId: id, summary: `Confirmed ${so.number}; stock reserved` });
      return updated;
    });
  }

  cancelOrder(id: string) {
    return this.prisma.tx(async (tx) => {
      const so = await this.lockOrder(tx, id);
      this.assertTransition(so.status, 'CANCELLED');
      if (so.status === 'CONFIRMED') {
        await this.ledger.reserve(
          tx,
          so.lines.map((l) => ({
            productId: l.productId,
            warehouseId: so.warehouseId,
            delta: dec(l.quantity.toString()).minus(l.deliveredQty.toString()).neg().toFixed(3),
          })),
          { check: false },
        );
      }
      const updated = await tx.salesOrder.update({ where: { id }, data: { status: 'CANCELLED' } });
      await this.syncCrm(tx, updated);
      await this.audit.record(tx, { action: 'so.cancelled', entity: 'SalesOrder', entityId: id, summary: `Cancelled ${so.number}` });
      return updated;
    });
  }

  /* ================================================================ deliveries */
  async listDeliveries(q: ListQuery) {
    const rows = await this.prisma.delivery.findMany({
      where: q.q ? { OR: [{ number: contains(q.q) }, { salesOrder: { number: contains(q.q) } }] } : undefined,
      include: {
        salesOrder: { select: { id: true, number: true, customer: { select: { name: true } } } },
        lines: { select: { quantity: true } },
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
      })),
      q,
    );
  }

  deliver(input: z.infer<typeof DeliverySchema>) {
    return this.prisma.tx(async (tx) => {
      const so = await this.lockOrder(tx, input.salesOrderId);
      if (!['CONFIRMED', 'PARTIALLY_DELIVERED'].includes(so.status)) {
        throw conflict('INVALID_STATE', 'Confirm the order before delivering');
      }
      const byLine = new Map(so.lines.map((l) => [l.id, l]));
      for (const d of input.lines) {
        const line = byLine.get(d.salesOrderLineId);
        if (!line) throw badRequest('INVALID_LINE', 'Line does not belong to this order');
        const open = dec(line.quantity.toString()).minus(line.deliveredQty.toString());
        if (dec(d.quantity).gt(open)) throw badRequest('OVER_DELIVERY', `Delivering more than ordered (open ${open.toFixed(3)})`);
      }
      const number = await this.seq.next(tx, 'DN');
      const dn = await tx.delivery.create({
        data: { number, salesOrderId: so.id, warehouseId: so.warehouseId, note: input.note, shippedById: RequestContext.actorId() },
      });
      // Release the reservation first, then take the stock out of the warehouse.
      await this.ledger.reserve(
        tx,
        input.lines.map((d) => ({ productId: byLine.get(d.salesOrderLineId)!.productId, warehouseId: so.warehouseId, delta: dec(d.quantity).neg().toFixed(3) })),
        { check: false },
      );
      const posted = await this.ledger.post(
        tx,
        input.lines.map((d) => ({
          productId: byLine.get(d.salesOrderLineId)!.productId,
          warehouseId: so.warehouseId,
          quantity: dec(d.quantity).neg().toFixed(3),
          type: 'SHIPMENT' as const,
          refType: 'Delivery',
          refId: dn.id,
          refNumber: number,
        })),
      );
      for (const [i, d] of input.lines.entries()) {
        const line = byLine.get(d.salesOrderLineId)!;
        await tx.salesOrderLine.update({ where: { id: line.id }, data: { deliveredQty: { increment: d.quantity } } });
        await tx.deliveryLine.create({
          data: { deliveryId: dn.id, salesOrderLineId: line.id, productId: line.productId, quantity: d.quantity, unitCost: posted[i]!.unitCost },
        });
      }
      const fresh = await tx.salesOrderLine.findMany({ where: { salesOrderId: so.id } });
      const complete = fresh.every((l) => dec(l.deliveredQty.toString()).gte(l.quantity.toString()));
      const updated = await tx.salesOrder.update({ where: { id: so.id }, data: { status: complete ? 'DELIVERED' : 'PARTIALLY_DELIVERED' } });
      await this.syncCrm(tx, updated);
      await this.audit.record(tx, { action: 'delivery.posted', entity: 'Delivery', entityId: dn.id, summary: `Shipped ${number} for ${so.number}` });
      return dn;
    });
  }

  /* ================================================================ invoices */
  async listInvoices(q: ListQuery & { overdue?: boolean }) {
    const rows = await this.prisma.invoice.findMany({
      where: {
        ...(q.status ? { status: q.status } : {}),
        ...(q.overdue ? { status: { in: OPEN_INVOICE }, dueDate: { lt: new Date() } } : {}),
        ...(q.q ? { OR: [{ number: contains(q.q) }, { customer: { name: contains(q.q) } }] } : {}),
      },
      include: { customer: { select: { id: true, name: true } }, salesOrder: { select: { id: true, number: true } } },
      ...cursorArgs(q),
    });
    return toPage(
      rows.map(({ snapshot: _s, ...r }) => ({
        ...r,
        balance: dec(r.total.toString()).minus(r.amountPaid.toString()).minus(r.amountCredited.toString()).toFixed(3),
        overdue: OPEN_INVOICE.includes(r.status) && r.dueDate < new Date(),
      })),
      q,
    );
  }

  async getInvoice(id: string) {
    const inv = await this.prisma.invoice.findUnique({
      where: { id },
      include: {
        customer: true,
        salesOrder: { select: { id: true, number: true } },
        lines: { include: { product: { select: { sku: true } } } },
        payments: { orderBy: { id: 'desc' } },
        creditNotes: { orderBy: { id: 'desc' } },
      },
    });
    if (!inv) throw notFound('Invoice');
    const totals = documentTotals(inv.lines.map((l) => ({ quantity: l.quantity.toString(), unitPrice: l.unitPrice.toString(), discountPct: l.discountPct.toString(), vatRate: l.vatRate.toString() })));
    return {
      ...inv,
      vatBreakdown: totals.vatBreakdown,
      balance: dec(inv.total.toString()).minus(inv.amountPaid.toString()).minus(inv.amountCredited.toString()).toFixed(3),
    };
  }

  /** Invoice everything delivered and not yet invoiced on a sales order. */
  invoiceOrder(input: z.infer<typeof InvoiceFromOrderSchema>) {
    return this.prisma.tx(async (tx) => {
      const so = await this.lockOrder(tx, input.salesOrderId);
      if (!['PARTIALLY_DELIVERED', 'DELIVERED'].includes(so.status)) {
        throw conflict('NOTHING_DELIVERED', 'Deliver goods before invoicing');
      }
      const toBill = so.lines
        .map((l) => ({ l, qty: dec(l.deliveredQty.toString()).minus(l.invoicedQty.toString()) }))
        .filter((x) => x.qty.gt(0));
      if (!toBill.length) throw conflict('ALREADY_INVOICED', 'All delivered goods are already invoiced');

      // Sequential on purpose: one transaction = one connection, queries cannot overlap.
      const customer = await tx.customer.findUniqueOrThrow({ where: { id: so.customerId } });
      const settings = await tx.companySettings.findUniqueOrThrow({ where: { id: 1 } });
      const products = await tx.product.findMany({ where: { id: { in: toBill.map((x) => x.l.productId) } }, select: { id: true, name: true } });
      const costs = await tx.$queryRaw<{ salesOrderLineId: string; cost: string }[]>`
        SELECT dl."salesOrderLineId", (SUM(dl.quantity * dl."unitCost") / NULLIF(SUM(dl.quantity), 0))::text AS cost
        FROM "DeliveryLine" dl JOIN "Delivery" d ON d.id = dl."deliveryId"
        WHERE d."salesOrderId" = ${so.id}::uuid GROUP BY dl."salesOrderLineId"`;
      const names = new Map(products.map((p) => [p.id, p.name]));
      const unitCost = new Map(costs.map((c) => [c.salesOrderLineId, c.cost]));
      const lines = toBill.map(({ l, qty }) => {
        const t = lineTotals({ quantity: qty, unitPrice: l.unitPrice.toString(), discountPct: l.discountPct.toString(), vatRate: l.vatRate.toString() });
        return {
          productId: l.productId,
          description: names.get(l.productId) ?? 'Item',
          quantity: qty.toFixed(3),
          unitPrice: l.unitPrice,
          discountPct: l.discountPct,
          vatRate: l.vatRate,
          lineNet: t.net,
          lineVat: t.vat,
          unitCost: dec(unitCost.get(l.id) ?? 0).toFixed(4),
        };
      });
      const totals = documentTotals(lines.map((l) => ({ ...l, unitPrice: l.unitPrice.toString(), discountPct: l.discountPct.toString(), vatRate: l.vatRate.toString() })));
      const costTotal = lines.reduce((s, l) => s.plus(dec(l.quantity).mul(l.unitCost)), dec(0)).toFixed(3);
      const issueDate = input.issueDate ?? new Date();
      const number = await this.seq.next(tx, 'INV', issueDate);
      const invoice = await tx.invoice.create({
        data: {
          number,
          customerId: so.customerId,
          salesOrderId: so.id,
          issueDate,
          dueDate: addDays(issueDate, customer.paymentTermsDays),
          subtotal: totals.subtotal,
          vatTotal: totals.vatTotal,
          total: totals.total,
          costTotal,
          createdById: RequestContext.actorId(),
          snapshot: {
            seller: { name: settings.legalName ?? settings.name, vatNumber: settings.vatNumber, crNumber: settings.crNumber, address: settings.address, phone: settings.phone, email: settings.email },
            buyer: { name: customer.name, vatNumber: customer.vatNumber, address: customer.address, code: customer.code },
            footer: settings.invoiceFooter,
            vatBreakdown: totals.vatBreakdown,
          },
          lines: { create: lines },
        },
      });
      for (const { l, qty } of toBill) {
        await tx.salesOrderLine.update({ where: { id: l.id }, data: { invoicedQty: { increment: qty.toFixed(3) } } });
      }
      const fresh = await tx.salesOrderLine.findMany({ where: { salesOrderId: so.id } });
      if (fresh.every((l) => dec(l.invoicedQty.toString()).gte(l.quantity.toString()))) {
        const updated = await tx.salesOrder.update({ where: { id: so.id }, data: { status: 'INVOICED' } });
        await this.syncCrm(tx, updated);
      }
      await this.audit.record(tx, {
        action: 'invoice.issued',
        entity: 'Invoice',
        entityId: invoice.id,
        summary: `Issued tax invoice ${number} to ${customer.name} · OMR ${totals.total}`,
      });
      return invoice;
    });
  }

  voidInvoice(id: string, reason: string) {
    return this.prisma.tx(async (tx) => {
      const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Invoice" WHERE id = ${id}::uuid FOR UPDATE`;
      if (!rows[0]) throw notFound('Invoice');
      const inv = await tx.invoice.findUniqueOrThrow({ where: { id }, include: { lines: true } });
      if (inv.status !== 'ISSUED' || dec(inv.amountPaid.toString()).gt(0) || dec(inv.amountCredited.toString()).gt(0)) {
        throw conflict('CANNOT_VOID', 'Only unpaid invoices without credit notes can be voided; issue a credit note instead');
      }
      if (inv.salesOrderId) {
        for (const l of inv.lines) {
          await tx.salesOrderLine.updateMany({
            where: { salesOrderId: inv.salesOrderId, productId: l.productId },
            data: { invoicedQty: { decrement: l.quantity } },
          });
        }
        await tx.salesOrder.updateMany({ where: { id: inv.salesOrderId, status: 'INVOICED' }, data: { status: 'DELIVERED' } });
      }
      const updated = await tx.invoice.update({ where: { id }, data: { status: 'VOID', voidedAt: new Date(), voidReason: reason } });
      await this.audit.record(tx, { action: 'invoice.voided', entity: 'Invoice', entityId: id, summary: `Voided ${inv.number}: ${reason}` });
      return updated;
    });
  }

  /* ================================================================ credit notes */
  async listCreditNotes(q: ListQuery) {
    const rows = await this.prisma.creditNote.findMany({
      where: q.q ? { OR: [{ number: contains(q.q) }, { invoice: { number: contains(q.q) } }] } : undefined,
      include: { invoice: { select: { id: true, number: true, customer: { select: { name: true } } } }, _count: { select: { lines: true } } },
      ...cursorArgs(q),
    });
    return toPage(rows, q);
  }

  createCreditNote(input: z.infer<typeof CreditNoteSchema>) {
    return this.prisma.tx(async (tx) => {
      const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Invoice" WHERE id = ${input.invoiceId}::uuid FOR UPDATE`;
      if (!rows[0]) throw notFound('Invoice');
      const inv = await tx.invoice.findUniqueOrThrow({ where: { id: input.invoiceId }, include: { lines: true } });
      if (!['ISSUED', 'PARTIALLY_PAID', 'PAID'].includes(inv.status)) throw conflict('INVALID_STATE', 'Invoice cannot be credited');
      const byLine = new Map(inv.lines.map((l) => [l.id, l]));
      const lines = input.lines.map((c) => {
        const l = byLine.get(c.invoiceLineId);
        if (!l) throw badRequest('INVALID_LINE', 'Line does not belong to this invoice');
        const open = dec(l.quantity.toString()).minus(l.creditedQty.toString());
        if (dec(c.quantity).gt(open)) throw badRequest('OVER_CREDIT', `Crediting more than invoiced (open ${open.toFixed(3)})`);
        const t = lineTotals({ quantity: c.quantity, unitPrice: l.unitPrice.toString(), discountPct: l.discountPct.toString(), vatRate: l.vatRate.toString() });
        return { l, quantity: c.quantity, net: t.net, vat: t.vat };
      });
      const subtotal = lines.reduce((s, x) => s.plus(x.net), dec(0));
      const vatTotal = lines.reduce((s, x) => s.plus(x.vat), dec(0));
      const total = subtotal.plus(vatTotal);
      const open = dec(inv.total.toString()).minus(inv.amountCredited.toString());
      if (total.gt(open)) throw badRequest('OVER_CREDIT', 'Credit exceeds the invoice total');

      const number = await this.seq.next(tx, 'CN');
      const cn = await tx.creditNote.create({
        data: {
          number,
          invoiceId: inv.id,
          customerId: inv.customerId,
          reason: input.reason,
          restockWarehouseId: input.restockWarehouseId ?? null,
          issueDate: new Date(),
          subtotal: subtotal.toFixed(3),
          vatTotal: vatTotal.toFixed(3),
          total: total.toFixed(3),
          createdById: RequestContext.actorId(),
          lines: {
            create: lines.map((x) => ({
              invoiceLineId: x.l.id,
              productId: x.l.productId,
              quantity: x.quantity,
              unitPrice: x.l.unitPrice,
              vatRate: x.l.vatRate,
              lineNet: x.net,
              lineVat: x.vat,
            })),
          },
        },
      });
      for (const x of lines) {
        await tx.invoiceLine.update({ where: { id: x.l.id }, data: { creditedQty: { increment: x.quantity } } });
      }
      if (input.restockWarehouseId) {
        await this.ledger.post(
          tx,
          lines.map((x) => ({
            productId: x.l.productId,
            warehouseId: input.restockWarehouseId!,
            quantity: x.quantity,
            unitCost: x.l.unitCost.toString(),
            type: 'RETURN_IN' as const,
            refType: 'CreditNote',
            refId: cn.id,
            refNumber: number,
          })),
        );
      }
      const credited = dec(inv.amountCredited.toString()).plus(total);
      const settled = credited.plus(inv.amountPaid.toString()).gte(inv.total.toString());
      await tx.invoice.update({
        where: { id: inv.id },
        data: { amountCredited: credited.toFixed(3), status: settled ? 'PAID' : inv.status },
      });
      await this.audit.record(tx, {
        action: 'creditnote.issued',
        entity: 'CreditNote',
        entityId: cn.id,
        summary: `Issued ${number} against ${inv.number} · OMR ${total.toFixed(3)}${input.restockWarehouseId ? ' (restocked)' : ''}`,
      });
      return cn;
    });
  }

  /* ================================================================ helpers */
  private assertTransition(from: string, to: SalesOrderStatus) {
    if (!canTransition(SALES_ORDER_TRANSITIONS, from as SalesOrderStatus, to)) {
      throw conflict('INVALID_TRANSITION', `Cannot move a ${from.toLowerCase().replace('_', ' ')} order to ${to.toLowerCase()}`);
    }
  }

  private async lockOrder(tx: Tx, id: string) {
    const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "SalesOrder" WHERE id = ${id}::uuid FOR UPDATE`;
    if (!rows[0]) throw notFound('Sales order');
    return tx.salesOrder.findUniqueOrThrow({ where: { id }, include: { lines: true } });
  }

  private syncCrm(tx: Tx, so: { id: string; number: string; status: string; requestedDate: Date | null; total: { toString(): string } }) {
    const payload: CrmOrderPayload = {
      ref: so.number,
      status: so.status.toLowerCase(),
      eta: so.requestedDate ? so.requestedDate.toISOString().slice(0, 10) : null,
      total: dec(so.total.toString()).toFixed(3),
    };
    return this.outbox.enqueue(tx, CRM_ORDER_TOPIC, so.id, payload);
  }
}
