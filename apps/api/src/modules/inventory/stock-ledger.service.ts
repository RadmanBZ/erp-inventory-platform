import { Injectable } from '@nestjs/common';
import { dec, qty as fmtQty, weightedAverageCost, type MovementType } from '@ledgr/shared';
import { badRequest } from '../../common/http/errors';
import { RequestContext } from '../../common/http/request-context';
import type { Tx } from '../../common/prisma/prisma.service';

export interface MovementInput {
  productId: string;
  warehouseId: string;
  /** Signed: positive into the warehouse, negative out of it. */
  quantity: string;
  /** Required for receipts and positive adjustments; outgoing moves always use average cost. */
  unitCost?: string;
  type: MovementType;
  refType: string;
  refId: string;
  refNumber: string;
  batchCode?: string | null;
  expiryDate?: Date | null;
  note?: string | null;
}

export interface PostedMovement extends MovementInput {
  unitCost: string;
  balanceAfter: string;
}

interface LockedLevel {
  productId: string;
  warehouseId: string;
  onHand: string;
  reserved: string;
  avgCost: string;
}

const key = (p: string, w: string) => `${p}:${w}`;

/**
 * The only writer of stock. Every change is an immutable StockMovement plus an update of the
 * StockLevel projection, in the caller's transaction. Rows are locked in a deterministic order
 * (product, warehouse) so concurrent postings serialise per SKU without deadlocking.
 */
@Injectable()
export class StockLedgerService {
  async post(tx: Tx, inputs: MovementInput[], opts: { allowNegative?: boolean } = {}): Promise<PostedMovement[]> {
    if (!inputs.length) return [];
    const levels = await this.lock(tx, inputs.map((i) => [i.productId, i.warehouseId] as const));
    const allowNegative = opts.allowNegative ?? (await this.allowNegative(tx));
    const actorId = RequestContext.actorId();
    const posted: PostedMovement[] = [];

    for (const m of inputs) {
      const level = levels.get(key(m.productId, m.warehouseId))!;
      const q = dec(m.quantity);
      if (q.isZero()) continue;
      const onHand = dec(level.onHand);
      let unitCost: string;

      if (q.gt(0)) {
        unitCost = dec(m.unitCost ?? level.avgCost).toFixed(4);
        level.avgCost = weightedAverageCost(onHand, level.avgCost, q, unitCost);
      } else {
        unitCost = dec(level.avgCost).toFixed(4);
        if (!allowNegative && onHand.plus(q).lt(0)) {
          throw badRequest('INSUFFICIENT_STOCK', 'Not enough stock to complete this movement', {
            productId: m.productId,
            warehouseId: m.warehouseId,
            onHand: fmtQty(onHand),
            requested: fmtQty(q.abs()),
          });
        }
      }
      level.onHand = onHand.plus(q).toFixed(3);

      const batchId = m.batchCode ? await this.batchId(tx, m.productId, m.batchCode, m.expiryDate ?? null) : null;
      await tx.stockMovement.create({
        data: {
          productId: m.productId,
          warehouseId: m.warehouseId,
          batchId,
          type: m.type,
          quantity: q.toFixed(3),
          unitCost,
          balanceAfter: level.onHand,
          refType: m.refType,
          refId: m.refId,
          refNumber: m.refNumber,
          note: m.note ?? null,
          createdById: actorId,
        },
      });
      posted.push({ ...m, unitCost, balanceAfter: level.onHand });
    }

    for (const level of levels.values()) {
      await tx.stockLevel.update({
        where: { productId_warehouseId: { productId: level.productId, warehouseId: level.warehouseId } },
        data: { onHand: level.onHand, avgCost: level.avgCost },
      });
    }
    return posted;
  }

  /** Change reserved quantity (sales order confirm / cancel / deliver). */
  async reserve(tx: Tx, lines: { productId: string; warehouseId: string; delta: string }[], opts: { check: boolean }) {
    if (!lines.length) return;
    const levels = await this.lock(tx, lines.map((l) => [l.productId, l.warehouseId] as const));
    const allowNegative = await this.allowNegative(tx);
    const totals = new Map<string, string>();
    for (const l of lines) {
      const k = key(l.productId, l.warehouseId);
      totals.set(k, dec(totals.get(k) ?? 0).plus(l.delta).toFixed(3));
    }
    for (const [k, delta] of totals) {
      const level = levels.get(k)!;
      const reserved = dec(level.reserved).plus(delta);
      const available = dec(level.onHand).minus(reserved);
      if (opts.check && dec(delta).gt(0) && !allowNegative && available.lt(0)) {
        throw badRequest('INSUFFICIENT_STOCK', 'Not enough available stock to reserve', {
          productId: level.productId,
          warehouseId: level.warehouseId,
          available: fmtQty(dec(level.onHand).minus(level.reserved)),
          requested: fmtQty(delta),
        });
      }
      level.reserved = (reserved.lt(0) ? dec(0) : reserved).toFixed(3);
      await tx.stockLevel.update({
        where: { productId_warehouseId: { productId: level.productId, warehouseId: level.warehouseId } },
        data: { reserved: level.reserved },
      });
    }
  }

  private async lock(tx: Tx, pairs: (readonly [string, string])[]) {
    const unique = [...new Map(pairs.map(([p, w]) => [key(p, w), [p, w] as const])).values()].sort((a, b) =>
      key(...a).localeCompare(key(...b)),
    );
    for (const [p, w] of unique) {
      await tx.$executeRaw`
        INSERT INTO "StockLevel" ("productId", "warehouseId", "updatedAt")
        VALUES (${p}::uuid, ${w}::uuid, now()) ON CONFLICT DO NOTHING`;
    }
    const levels = new Map<string, LockedLevel>();
    for (const [p, w] of unique) {
      const rows = await tx.$queryRaw<LockedLevel[]>`
        SELECT "productId", "warehouseId", "onHand"::text, "reserved"::text, "avgCost"::text
        FROM "StockLevel" WHERE "productId" = ${p}::uuid AND "warehouseId" = ${w}::uuid FOR UPDATE`;
      levels.set(key(p, w), rows[0]!);
    }
    return levels;
  }

  private async allowNegative(tx: Tx) {
    const s = await tx.companySettings.findUnique({ where: { id: 1 }, select: { allowNegativeStock: true } });
    return s?.allowNegativeStock ?? false;
  }

  private async batchId(tx: Tx, productId: string, code: string, expiry: Date | null) {
    const b = await tx.batch.upsert({
      where: { productId_code: { productId, code } },
      update: expiry ? { expiryDate: expiry } : {},
      create: { productId, code, expiryDate: expiry },
      select: { id: true },
    });
    return b.id;
  }
}
