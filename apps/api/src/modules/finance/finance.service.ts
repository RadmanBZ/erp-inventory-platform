import { Injectable } from '@nestjs/common';
import { dec } from '@ledgr/shared';
import type { PaymentSchema } from '@ledgr/shared';
import type { z } from 'zod';
import { AuditService } from '../../common/audit/audit.service';
import { badRequest, conflict, notFound } from '../../common/http/errors';
import { contains, cursorArgs, toPage, type ListQuery } from '../../common/http/pagination';
import { RequestContext } from '../../common/http/request-context';
import { SequenceService } from '../../common/numbering/sequence.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { Prisma } from '../../generated/prisma/client';

export interface AgingRow {
  partyId: string;
  party: string;
  current: string;
  d30: string;
  d60: string;
  d90: string;
  d90plus: string;
  total: string;
}

/** Static SQL fragment (no user input), injected with Prisma.raw. */
const agingSql = (amount: string) => Prisma.raw(`
  COALESCE(SUM(${amount}) FILTER (WHERE "dueDate" >= current_date), 0)::text AS current,
  COALESCE(SUM(${amount}) FILTER (WHERE current_date - "dueDate" BETWEEN 1 AND 30), 0)::text AS d30,
  COALESCE(SUM(${amount}) FILTER (WHERE current_date - "dueDate" BETWEEN 31 AND 60), 0)::text AS d60,
  COALESCE(SUM(${amount}) FILTER (WHERE current_date - "dueDate" BETWEEN 61 AND 90), 0)::text AS d90,
  COALESCE(SUM(${amount}) FILTER (WHERE current_date - "dueDate" > 90), 0)::text AS d90plus,
  COALESCE(SUM(${amount}), 0)::text AS total`);

@Injectable()
export class FinanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly seq: SequenceService,
    private readonly audit: AuditService,
  ) {}

  async listPayments(q: ListQuery & { direction?: 'IN' | 'OUT' }) {
    const rows = await this.prisma.payment.findMany({
      where: {
        ...(q.direction ? { direction: q.direction } : {}),
        ...(q.q ? { OR: [{ number: contains(q.q) }, { partyName: contains(q.q) }, { reference: contains(q.q) }] } : {}),
      },
      include: { invoice: { select: { id: true, number: true } }, bill: { select: { id: true, number: true } } },
      ...cursorArgs(q),
    });
    return toPage(rows, q);
  }

  /** Allocate a payment to one invoice (IN) or one supplier bill (OUT); never overpay. */
  recordPayment(input: z.infer<typeof PaymentSchema>) {
    return this.prisma.tx(async (tx) => {
      const number = await this.seq.next(tx, 'PAY', input.paidAt);
      const amount = dec(input.amount);
      let partyName: string;
      let docNumber: string;

      if (input.direction === 'IN') {
        const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Invoice" WHERE id = ${input.invoiceId!}::uuid FOR UPDATE`;
        if (!rows[0]) throw notFound('Invoice');
        const inv = await tx.invoice.findUniqueOrThrow({ where: { id: input.invoiceId! }, include: { customer: true } });
        if (!['ISSUED', 'PARTIALLY_PAID'].includes(inv.status)) throw conflict('INVALID_STATE', `Invoice is ${inv.status.toLowerCase()}`);
        const balance = dec(inv.total.toString()).minus(inv.amountPaid.toString()).minus(inv.amountCredited.toString());
        if (amount.gt(balance)) throw badRequest('OVERPAYMENT', `Amount exceeds the balance of OMR ${balance.toFixed(3)}`);
        const paid = dec(inv.amountPaid.toString()).plus(amount);
        await tx.invoice.update({
          where: { id: inv.id },
          data: { amountPaid: paid.toFixed(3), status: amount.eq(balance) ? 'PAID' : 'PARTIALLY_PAID' },
        });
        partyName = inv.customer.name;
        docNumber = inv.number;
      } else {
        const rows = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "SupplierBill" WHERE id = ${input.billId!}::uuid FOR UPDATE`;
        if (!rows[0]) throw notFound('Supplier bill');
        const bill = await tx.supplierBill.findUniqueOrThrow({ where: { id: input.billId! }, include: { supplier: true } });
        if (!['OPEN', 'PARTIALLY_PAID'].includes(bill.status)) throw conflict('INVALID_STATE', `Bill is ${bill.status.toLowerCase()}`);
        const balance = dec(bill.total.toString()).minus(bill.amountPaid.toString());
        if (amount.gt(balance)) throw badRequest('OVERPAYMENT', `Amount exceeds the balance of OMR ${balance.toFixed(3)}`);
        await tx.supplierBill.update({
          where: { id: bill.id },
          data: { amountPaid: dec(bill.amountPaid.toString()).plus(amount).toFixed(3), status: amount.eq(balance) ? 'PAID' : 'PARTIALLY_PAID' },
        });
        partyName = bill.supplier.name;
        docNumber = bill.number;
      }

      const payment = await tx.payment.create({
        data: {
          number,
          direction: input.direction,
          invoiceId: input.direction === 'IN' ? input.invoiceId : null,
          billId: input.direction === 'OUT' ? input.billId : null,
          partyName,
          amount: amount.toFixed(3),
          method: input.method,
          paidAt: input.paidAt,
          reference: input.reference,
          createdById: RequestContext.actorId(),
        },
      });
      await this.audit.record(tx, {
        action: 'payment.recorded',
        entity: 'Payment',
        entityId: payment.id,
        summary: `${input.direction === 'IN' ? 'Received' : 'Paid'} OMR ${amount.toFixed(3)} ${input.direction === 'IN' ? 'from' : 'to'} ${partyName} for ${docNumber}`,
      });
      return payment;
    });
  }

  async receivables() {
    const rows = await this.prisma.$queryRaw<AgingRow[]>`
      SELECT c.id AS "partyId", c.name AS party, ${agingSql('i.total - i."amountPaid" - i."amountCredited"')}
      FROM "Invoice" i JOIN "Customer" c ON c.id = i."customerId"
      WHERE i.status IN ('ISSUED', 'PARTIALLY_PAID')
      GROUP BY c.id ORDER BY SUM(i.total - i."amountPaid" - i."amountCredited") DESC`;
    return this.withTotals(rows);
  }

  async payables() {
    const rows = await this.prisma.$queryRaw<AgingRow[]>`
      SELECT s.id AS "partyId", s.name AS party, ${agingSql('b.total - b."amountPaid"')}
      FROM "SupplierBill" b JOIN "Supplier" s ON s.id = b."supplierId"
      WHERE b.status IN ('OPEN', 'PARTIALLY_PAID')
      GROUP BY s.id ORDER BY SUM(b.total - b."amountPaid") DESC`;
    return this.withTotals(rows);
  }

  /** Oman VAT return figures for a period (standard-rated supplies, zero-rated, input VAT). */
  async vatReturn(from: Date, to: Date) {
    const [sales, credits, purchases, byMonth] = await Promise.all([
      this.prisma.$queryRaw<{ rate: string; taxable: string; vat: string }[]>`
        SELECT l."vatRate"::text AS rate, SUM(l."lineNet")::text AS taxable, SUM(l."lineVat")::text AS vat
        FROM "InvoiceLine" l JOIN "Invoice" i ON i.id = l."invoiceId"
        WHERE i.status <> 'VOID' AND i."issueDate" BETWEEN ${from} AND ${to}
        GROUP BY l."vatRate" ORDER BY l."vatRate" DESC`,
      this.prisma.$queryRaw<{ taxable: string; vat: string }[]>`
        SELECT COALESCE(SUM(subtotal), 0)::text AS taxable, COALESCE(SUM("vatTotal"), 0)::text AS vat
        FROM "CreditNote" WHERE "issueDate" BETWEEN ${from} AND ${to}`,
      this.prisma.$queryRaw<{ taxable: string; vat: string }[]>`
        SELECT COALESCE(SUM(subtotal), 0)::text AS taxable, COALESCE(SUM("vatTotal"), 0)::text AS vat
        FROM "SupplierBill" WHERE status <> 'VOID' AND "issueDate" BETWEEN ${from} AND ${to}`,
      this.prisma.$queryRaw<{ month: string; output: string; input: string }[]>`
        SELECT m.month,
               COALESCE((SELECT SUM("vatTotal") FROM "Invoice" WHERE status <> 'VOID' AND to_char("issueDate", 'YYYY-MM') = m.month), 0)::text AS output,
               COALESCE((SELECT SUM("vatTotal") FROM "SupplierBill" WHERE status <> 'VOID' AND to_char("issueDate", 'YYYY-MM') = m.month), 0)::text AS input
        FROM (SELECT to_char(d, 'YYYY-MM') AS month FROM generate_series(date_trunc('month', ${from}::date), ${to}::date, interval '1 month') d) m
        ORDER BY m.month`,
    ]);
    const std = sales.filter((s) => Number(s.rate) > 0);
    const zero = sales.filter((s) => Number(s.rate) === 0);
    const sum = (rows: { taxable: string; vat?: string }[], k: 'taxable' | 'vat') => rows.reduce((s, r) => s.plus(r[k] ?? 0), dec(0));
    const outputVat = sum(std, 'vat').minus(credits[0]?.vat ?? 0);
    const inputVat = dec(purchases[0]?.vat ?? 0);
    return {
      period: { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) },
      boxes: {
        standardRatedSupplies: sum(std, 'taxable').toFixed(3),
        zeroRatedSupplies: sum(zero, 'taxable').toFixed(3),
        creditNotesIssued: dec(credits[0]?.taxable ?? 0).toFixed(3),
        outputVat: outputVat.toFixed(3),
        purchasesTaxable: dec(purchases[0]?.taxable ?? 0).toFixed(3),
        inputVat: inputVat.toFixed(3),
        netVatPayable: outputVat.minus(inputVat).toFixed(3),
      },
      byMonth: byMonth.map((m) => ({ month: m.month, output: Number(m.output), input: Number(m.input) })),
    };
  }

  private withTotals(rows: AgingRow[]) {
    const keys = ['current', 'd30', 'd60', 'd90', 'd90plus', 'total'] as const;
    const totals = Object.fromEntries(keys.map((k) => [k, rows.reduce((s, r) => s.plus(r[k]), dec(0)).toFixed(3)]));
    return { rows: rows.map((r) => ({ ...r, ...Object.fromEntries(keys.map((k) => [k, dec(r[k]).toFixed(3)])) })), totals };
  }
}
