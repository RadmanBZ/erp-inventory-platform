import { Injectable } from '@nestjs/common';
import { dec, type MovementType } from '@ledgr/shared';
import type { AdjustmentSchema, StockCountCreateSchema, StockCountEntrySchema, TransferSchema, WarehouseSchema } from '@ledgr/shared';
import type { z } from 'zod';
import { AuditService } from '../../common/audit/audit.service';
import { badRequest, conflict, notFound } from '../../common/http/errors';
import { contains, cursorArgs, toPage, type ListQuery } from '../../common/http/pagination';
import { RequestContext } from '../../common/http/request-context';
import { SequenceService } from '../../common/numbering/sequence.service';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';
import { StockLedgerService } from './stock-ledger.service';

export interface StockRow {
  productId: string;
  sku: string;
  name: string;
  category: string | null;
  unit: string;
  warehouseId: string;
  warehouseCode: string;
  warehouse: string;
  onHand: string;
  reserved: string;
  available: string;
  avgCost: string;
  value: string;
  reorderPoint: string;
  low: boolean;
}

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: StockLedgerService,
    private readonly seq: SequenceService,
    private readonly audit: AuditService,
  ) {}

  /* ---------------- stock levels ---------------- */
  async stock(q: { q?: string; warehouseId?: string; low?: boolean; limit: number; offset: number }) {
    const where: Prisma.Sql[] = [Prisma.sql`p."isActive" = true`];
    if (q.warehouseId) where.push(Prisma.sql`s."warehouseId" = ${q.warehouseId}::uuid`);
    if (q.q) where.push(Prisma.sql`(p.name ILIKE ${'%' + q.q + '%'} OR p.sku ILIKE ${'%' + q.q + '%'})`);
    if (q.low) where.push(Prisma.sql`(s."onHand" - s.reserved) < p."reorderPoint"`);
    const cond = Prisma.join(where, ' AND ');
    const [rows, totals] = await Promise.all([
      this.prisma.$queryRaw<StockRow[]>`
        SELECT p.id AS "productId", p.sku, p.name, c.name AS category, u.code AS unit,
               w.id AS "warehouseId", w.code AS "warehouseCode", w.name AS warehouse,
               s."onHand"::text, s.reserved::text, (s."onHand" - s.reserved)::text AS available,
               s."avgCost"::text, ROUND(s."onHand" * s."avgCost", 3)::text AS value,
               p."reorderPoint"::text, ((s."onHand" - s.reserved) < p."reorderPoint") AS low
        FROM "StockLevel" s
        JOIN "Product" p ON p.id = s."productId"
        JOIN "Warehouse" w ON w.id = s."warehouseId"
        JOIN "Unit" u ON u.id = p."unitId"
        LEFT JOIN "Category" c ON c.id = p."categoryId"
        WHERE ${cond}
        ORDER BY low DESC, p.name, w.code
        LIMIT ${q.limit} OFFSET ${q.offset}`,
      this.prisma.$queryRaw<{ rows: bigint; value: string; low: bigint; units: string }[]>`
        SELECT COUNT(*) AS rows, COALESCE(SUM(s."onHand" * s."avgCost"), 0)::text AS value,
               COUNT(*) FILTER (WHERE (s."onHand" - s.reserved) < p."reorderPoint") AS low,
               COALESCE(SUM(s."onHand"), 0)::text AS units
        FROM "StockLevel" s JOIN "Product" p ON p.id = s."productId" WHERE ${cond}`,
    ]);
    const t = totals[0]!;
    return {
      items: rows,
      total: Number(t.rows),
      summary: { value: dec(t.value).toFixed(3), lowCount: Number(t.low), units: t.units },
    };
  }

  async movements(q: ListQuery & { productId?: string; warehouseId?: string; type?: string }) {
    const rows = await this.prisma.stockMovement.findMany({
      where: {
        ...(q.productId ? { productId: q.productId } : {}),
        ...(q.warehouseId ? { warehouseId: q.warehouseId } : {}),
        ...(q.type ? { type: q.type as MovementType } : {}),
        ...(q.q ? { OR: [{ refNumber: contains(q.q) }, { product: { name: contains(q.q) } }, { product: { sku: contains(q.q) } }] } : {}),
      },
      include: {
        product: { select: { sku: true, name: true } },
        warehouse: { select: { code: true, name: true } },
        batch: { select: { code: true } },
      },
      ...cursorArgs(q),
    });
    return toPage(rows, q);
  }

  async batches(q: { q?: string; expiringDays?: number }) {
    const rows = await this.prisma.$queryRaw<
      { id: string; code: string; expiryDate: Date | null; productId: string; sku: string; name: string; onHand: string; warehouses: string }[]
    >`
      SELECT b.id, b.code, b."expiryDate", p.id AS "productId", p.sku, p.name,
             COALESCE(SUM(m.quantity), 0)::text AS "onHand",
             COALESCE(string_agg(DISTINCT w.code, ', '), '') AS warehouses
      FROM "Batch" b
      JOIN "Product" p ON p.id = b."productId"
      LEFT JOIN "StockMovement" m ON m."batchId" = b.id
      LEFT JOIN "Warehouse" w ON w.id = m."warehouseId"
      WHERE (${q.q ?? null}::text IS NULL OR p.name ILIKE '%' || ${q.q ?? ''} || '%' OR b.code ILIKE '%' || ${q.q ?? ''} || '%')
      GROUP BY b.id, p.id
      HAVING COALESCE(SUM(m.quantity), 0) > 0
      ORDER BY b."expiryDate" ASC NULLS LAST
      LIMIT 500`;
    const now = Date.now();
    return rows.map((r) => {
      const days = r.expiryDate ? Math.ceil((r.expiryDate.getTime() - now) / 86_400_000) : null;
      return { ...r, daysToExpiry: days, status: days === null ? 'NO_EXPIRY' : days < 0 ? 'EXPIRED' : days <= 30 ? 'EXPIRING' : 'OK' };
    });
  }

  /* ---------------- warehouses ---------------- */
  async warehouses() {
    const [list, stats] = await Promise.all([
      this.prisma.warehouse.findMany({ orderBy: { code: 'asc' }, include: { locations: { orderBy: { code: 'asc' } } } }),
      this.prisma.$queryRaw<{ warehouseId: string; skus: bigint; units: string; value: string }[]>`
        SELECT "warehouseId", COUNT(*) FILTER (WHERE "onHand" <> 0) AS skus, SUM("onHand")::text AS units,
               ROUND(SUM("onHand" * "avgCost"), 3)::text AS value
        FROM "StockLevel" GROUP BY "warehouseId"`,
    ]);
    const byId = new Map(stats.map((s) => [s.warehouseId, s]));
    return list.map((w) => ({
      ...w,
      skus: Number(byId.get(w.id)?.skus ?? 0),
      units: byId.get(w.id)?.units ?? '0',
      value: byId.get(w.id)?.value ?? '0.000',
    }));
  }

  async saveWarehouse(id: string | null, input: z.infer<typeof WarehouseSchema>) {
    const { locations, ...data } = input;
    return this.prisma.tx(async (tx) => {
      const w = id
        ? await tx.warehouse.update({ where: { id }, data })
        : await tx.warehouse.create({ data });
      for (const loc of locations) {
        await tx.location.upsert({
          where: { warehouseId_code: { warehouseId: w.id, code: loc.code } },
          update: { name: loc.name },
          create: { warehouseId: w.id, code: loc.code, name: loc.name },
        });
      }
      await this.audit.record(tx, {
        action: id ? 'warehouse.updated' : 'warehouse.created',
        entity: 'Warehouse',
        entityId: w.id,
        summary: `${id ? 'Updated' : 'Created'} warehouse ${w.code} · ${w.name}`,
        after: input,
      });
      return w;
    });
  }

  /* ---------------- transfers ---------------- */
  async listTransfers(q: ListQuery) {
    const rows = await this.prisma.stockTransfer.findMany({
      where: { ...(q.status ? { status: q.status } : {}), ...(q.q ? { number: contains(q.q) } : {}) },
      include: { _count: { select: { lines: true } } },
      ...cursorArgs(q),
    });
    const whs = await this.warehouseNames();
    return toPage(
      rows.map((r) => ({ ...r, from: whs.get(r.fromWarehouseId), to: whs.get(r.toWarehouseId) })),
      q,
    );
  }

  async getTransfer(id: string) {
    const t = await this.prisma.stockTransfer.findUnique({ where: { id }, include: { lines: true } });
    if (!t) throw notFound('Transfer');
    const [whs, products] = await Promise.all([this.warehouseNames(), this.productNames(t.lines.map((l) => l.productId))]);
    return {
      ...t,
      from: whs.get(t.fromWarehouseId),
      to: whs.get(t.toWarehouseId),
      lines: t.lines.map((l) => ({ ...l, product: products.get(l.productId) })),
    };
  }

  createTransfer(input: z.infer<typeof TransferSchema>) {
    return this.prisma.tx(async (tx) => {
      const number = await this.seq.next(tx, 'TR');
      const t = await tx.stockTransfer.create({
        data: {
          number,
          fromWarehouseId: input.fromWarehouseId,
          toWarehouseId: input.toWarehouseId,
          note: input.note,
          createdById: RequestContext.actorId(),
          lines: { create: input.lines.map((l) => ({ productId: l.productId, quantity: l.quantity, batchCode: l.batchCode })) },
        },
      });
      await this.audit.record(tx, {
        action: 'transfer.created',
        entity: 'Transfer',
        entityId: t.id,
        summary: `Drafted transfer ${number} (${input.lines.length} lines)`,
      });
      return t;
    });
  }

  /** DRAFT → IN_TRANSIT: stock leaves the source at its average cost. */
  dispatchTransfer(id: string) {
    return this.prisma.tx(async (tx) => {
      const t = await this.lockTransfer(tx, id, 'DRAFT');
      const posted = await this.ledger.post(
        tx,
        t.lines.map((l) => ({
          productId: l.productId,
          warehouseId: t.fromWarehouseId,
          quantity: dec(l.quantity).neg().toFixed(3),
          type: 'TRANSFER_OUT' as const,
          refType: 'Transfer',
          refId: t.id,
          refNumber: t.number,
          batchCode: l.batchCode,
        })),
      );
      for (const [i, l] of t.lines.entries()) {
        await tx.stockTransferLine.update({ where: { id: l.id }, data: { unitCost: posted[i]!.unitCost } });
      }
      const updated = await tx.stockTransfer.update({ where: { id }, data: { status: 'IN_TRANSIT', dispatchedAt: new Date() } });
      await this.audit.record(tx, {
        action: 'transfer.dispatched',
        entity: 'Transfer',
        entityId: id,
        summary: `Dispatched ${t.number} (${t.lines.length} lines)`,
      });
      return updated;
    });
  }

  /** IN_TRANSIT → RECEIVED: stock arrives at the destination carrying the dispatch cost. */
  receiveTransfer(id: string) {
    return this.prisma.tx(async (tx) => {
      const t = await this.lockTransfer(tx, id, 'IN_TRANSIT');
      await this.ledger.post(
        tx,
        t.lines.map((l) => ({
          productId: l.productId,
          warehouseId: t.toWarehouseId,
          quantity: dec(l.quantity).toFixed(3),
          unitCost: l.unitCost.toString(),
          type: 'TRANSFER_IN' as const,
          refType: 'Transfer',
          refId: t.id,
          refNumber: t.number,
          batchCode: l.batchCode,
        })),
      );
      const updated = await tx.stockTransfer.update({ where: { id }, data: { status: 'RECEIVED', receivedAt: new Date() } });
      await this.audit.record(tx, { action: 'transfer.received', entity: 'Transfer', entityId: id, summary: `Received ${t.number}` });
      return updated;
    });
  }

  cancelTransfer(id: string) {
    return this.prisma.tx(async (tx) => {
      const t = await this.lockTransfer(tx, id, 'DRAFT');
      const updated = await tx.stockTransfer.update({ where: { id }, data: { status: 'CANCELLED' } });
      await this.audit.record(tx, { action: 'transfer.cancelled', entity: 'Transfer', entityId: id, summary: `Cancelled ${t.number}` });
      return updated;
    });
  }

  /* ---------------- adjustments ---------------- */
  async listAdjustments(q: ListQuery) {
    const rows = await this.prisma.stockAdjustment.findMany({
      where: q.q ? { number: contains(q.q) } : undefined,
      include: { lines: true },
      ...cursorArgs(q),
    });
    const [whs, products] = await Promise.all([this.warehouseNames(), this.productNames(rows.flatMap((r) => r.lines.map((l) => l.productId)))]);
    return toPage(
      rows.map((r) => ({
        ...r,
        warehouse: whs.get(r.warehouseId),
        value: r.lines.reduce((s, l) => s.plus(dec(l.quantity).mul(l.unitCost.toString())), dec(0)).toFixed(3),
        lines: r.lines.map((l) => ({ ...l, product: products.get(l.productId) })),
      })),
      q,
    );
  }

  createAdjustment(input: z.infer<typeof AdjustmentSchema>) {
    return this.prisma.tx(async (tx) => {
      const number = await this.seq.next(tx, 'ADJ');
      const adj = await tx.stockAdjustment.create({
        data: { number, warehouseId: input.warehouseId, reason: input.reason, note: input.note, createdById: RequestContext.actorId() },
      });
      const posted = await this.ledger.post(
        tx,
        input.lines.map((l) => ({
          productId: l.productId,
          warehouseId: input.warehouseId,
          quantity: l.quantity,
          unitCost: l.unitCost,
          type: (input.reason === 'OPENING' ? 'OPENING' : 'ADJUSTMENT') as MovementType,
          refType: 'Adjustment',
          refId: adj.id,
          refNumber: number,
          batchCode: l.batchCode,
          expiryDate: l.expiryDate,
          note: input.reason,
        })),
        { allowNegative: false },
      );
      await tx.stockAdjustmentLine.createMany({
        data: posted.map((p) => ({ adjustmentId: adj.id, productId: p.productId, quantity: p.quantity, unitCost: p.unitCost, batchCode: p.batchCode })),
      });
      await this.audit.record(tx, {
        action: 'adjustment.posted',
        entity: 'Adjustment',
        entityId: adj.id,
        summary: `Posted ${number} · ${input.reason.toLowerCase()} (${input.lines.length} lines)`,
      });
      return adj;
    });
  }

  /* ---------------- stock counts ---------------- */
  async listCounts(q: ListQuery) {
    const rows = await this.prisma.stockCount.findMany({
      where: q.status ? { status: q.status } : undefined,
      include: { _count: { select: { lines: true } } },
      ...cursorArgs(q),
    });
    const whs = await this.warehouseNames();
    return toPage(rows.map((r) => ({ ...r, warehouse: whs.get(r.warehouseId) })), q);
  }

  async getCount(id: string) {
    const c = await this.prisma.stockCount.findUnique({ where: { id }, include: { lines: true } });
    if (!c) throw notFound('Stock count');
    const [whs, products] = await Promise.all([this.warehouseNames(), this.productNames(c.lines.map((l) => l.productId))]);
    return {
      ...c,
      warehouse: whs.get(c.warehouseId),
      lines: c.lines
        .map((l) => ({
          ...l,
          product: products.get(l.productId),
          variance: l.countedQty === null ? null : dec(l.countedQty.toString()).minus(l.expectedQty.toString()).toFixed(3),
        }))
        .sort((a, b) => (a.product?.name ?? '').localeCompare(b.product?.name ?? '')),
    };
  }

  /** Snapshot the expected quantities now; posting later books only the variance. */
  createCount(input: z.infer<typeof StockCountCreateSchema>) {
    return this.prisma.tx(async (tx) => {
      const levels = await tx.stockLevel.findMany({
        where: { warehouseId: input.warehouseId, ...(input.categoryId ? { product: { categoryId: input.categoryId } } : {}) },
        select: { productId: true, onHand: true },
      });
      if (!levels.length) throw badRequest('NOTHING_TO_COUNT', 'This warehouse has no stock records to count');
      const number = await this.seq.next(tx, 'CNT');
      const c = await tx.stockCount.create({
        data: {
          number,
          warehouseId: input.warehouseId,
          note: input.note,
          createdById: RequestContext.actorId(),
          lines: { create: levels.map((l) => ({ productId: l.productId, expectedQty: l.onHand })) },
        },
      });
      await this.audit.record(tx, { action: 'count.opened', entity: 'StockCount', entityId: c.id, summary: `Opened ${number} (${levels.length} SKUs)` });
      return c;
    });
  }

  async enterCounts(id: string, input: z.infer<typeof StockCountEntrySchema>) {
    const c = await this.prisma.stockCount.findUnique({ where: { id }, select: { status: true } });
    if (!c) throw notFound('Stock count');
    if (c.status !== 'OPEN') throw conflict('INVALID_STATE', 'Only open counts can be edited');
    await this.prisma.tx(async (tx) => {
      for (const l of input.lines) {
        await tx.stockCountLine.update({ where: { countId_productId: { countId: id, productId: l.productId } }, data: { countedQty: l.countedQty } });
      }
    });
    return this.getCount(id);
  }

  postCount(id: string) {
    return this.prisma.tx(async (tx) => {
      const rows = await tx.$queryRaw<{ status: string }[]>`SELECT status FROM "StockCount" WHERE id = ${id}::uuid FOR UPDATE`;
      if (!rows[0]) throw notFound('Stock count');
      if (rows[0].status !== 'OPEN') throw conflict('INVALID_STATE', 'Count is already closed');
      const c = await tx.stockCount.findUniqueOrThrow({ where: { id }, include: { lines: true } });
      const variances = c.lines
        .filter((l) => l.countedQty !== null)
        .map((l) => ({ l, diff: dec(l.countedQty!.toString()).minus(l.expectedQty.toString()) }))
        .filter((v) => !v.diff.isZero());
      await this.ledger.post(
        tx,
        variances.map(({ l, diff }) => ({
          productId: l.productId,
          warehouseId: c.warehouseId,
          quantity: diff.toFixed(3),
          type: 'COUNT' as const,
          refType: 'StockCount',
          refId: c.id,
          refNumber: c.number,
        })),
        { allowNegative: true },
      );
      const updated = await tx.stockCount.update({ where: { id }, data: { status: 'POSTED', postedAt: new Date() } });
      await this.audit.record(tx, {
        action: 'count.posted',
        entity: 'StockCount',
        entityId: id,
        summary: `Posted ${c.number}: ${variances.length} variances booked`,
      });
      return updated;
    });
  }

  /* ---------------- helpers ---------------- */
  private async lockTransfer(tx: Prisma.TransactionClient, id: string, expected: string) {
    const rows = await tx.$queryRaw<{ status: string }[]>`SELECT status FROM "StockTransfer" WHERE id = ${id}::uuid FOR UPDATE`;
    if (!rows[0]) throw notFound('Transfer');
    if (rows[0].status !== expected) throw conflict('INVALID_STATE', `Transfer is ${rows[0].status.toLowerCase()}`);
    return tx.stockTransfer.findUniqueOrThrow({ where: { id }, include: { lines: true } });
  }

  private async warehouseNames() {
    const list = await this.prisma.warehouse.findMany({ select: { id: true, code: true, name: true } });
    return new Map(list.map((w) => [w.id, w]));
  }

  private async productNames(ids: string[]) {
    const list = await this.prisma.product.findMany({ where: { id: { in: [...new Set(ids)] } }, select: { id: true, sku: true, name: true } });
    return new Map(list.map((p) => [p.id, p]));
  }
}
