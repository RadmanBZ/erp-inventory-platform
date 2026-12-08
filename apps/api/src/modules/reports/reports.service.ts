import { Injectable } from '@nestjs/common';
import { dec } from '@ledgr/shared';
import { PrismaService } from '../../common/prisma/prisma.service';

const num = (v: string | number | bigint | null | undefined) => Number(v ?? 0);

/**
 * Read-side aggregates. Everything is computed in SQL over indexed columns so the dashboard
 * stays one round-trip per widget and does not pull rows into Node.
 */
@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async dashboard() {
    const db = this.prisma;
    const [kpi, series, categories, top, low, aging, warehouses, activity] = await Promise.all([
      db.$queryRaw<
        {
          rev30: string;
          revPrev: string;
          cost30: string;
          openSo: bigint;
          openPo: bigint;
          invValue: string;
          arOpen: string;
          arOverdue: string;
          lowCount: bigint;
        }[]
      >`
        SELECT
          (SELECT COALESCE(SUM(subtotal), 0) FROM "Invoice" WHERE status <> 'VOID' AND "issueDate" > current_date - 30)::text AS rev30,
          (SELECT COALESCE(SUM(subtotal), 0) FROM "Invoice" WHERE status <> 'VOID' AND "issueDate" > current_date - 60 AND "issueDate" <= current_date - 30)::text AS "revPrev",
          (SELECT COALESCE(SUM("costTotal"), 0) FROM "Invoice" WHERE status <> 'VOID' AND "issueDate" > current_date - 30)::text AS cost30,
          (SELECT COUNT(*) FROM "SalesOrder" WHERE status IN ('CONFIRMED', 'PARTIALLY_DELIVERED')) AS "openSo",
          (SELECT COUNT(*) FROM "PurchaseOrder" WHERE status IN ('APPROVED', 'PARTIALLY_RECEIVED')) AS "openPo",
          (SELECT COALESCE(SUM("onHand" * "avgCost"), 0) FROM "StockLevel")::text AS "invValue",
          (SELECT COALESCE(SUM(total - "amountPaid" - "amountCredited"), 0) FROM "Invoice" WHERE status IN ('ISSUED', 'PARTIALLY_PAID'))::text AS "arOpen",
          (SELECT COALESCE(SUM(total - "amountPaid" - "amountCredited"), 0) FROM "Invoice" WHERE status IN ('ISSUED', 'PARTIALLY_PAID') AND "dueDate" < current_date)::text AS "arOverdue",
          (SELECT COUNT(*) FROM "StockLevel" s JOIN "Product" p ON p.id = s."productId"
             WHERE p."isActive" AND p."reorderPoint" > 0 AND s."onHand" - s.reserved < p."reorderPoint") AS "lowCount"`,
      db.$queryRaw<{ date: Date; revenue: string; cost: string }[]>`
        SELECT d::date AS date, COALESCE(SUM(i.subtotal), 0)::text AS revenue, COALESCE(SUM(i."costTotal"), 0)::text AS cost
        FROM generate_series(current_date - 89, current_date, interval '1 day') d
        LEFT JOIN "Invoice" i ON i."issueDate" = d::date AND i.status <> 'VOID'
        GROUP BY d ORDER BY d`,
      db.$queryRaw<{ name: string; value: string }[]>`
        SELECT COALESCE(c.name, 'Uncategorised') AS name, SUM(l."lineNet")::text AS value
        FROM "InvoiceLine" l JOIN "Invoice" i ON i.id = l."invoiceId"
        JOIN "Product" p ON p.id = l."productId" LEFT JOIN "Category" c ON c.id = p."categoryId"
        WHERE i.status <> 'VOID' AND i."issueDate" > current_date - 30
        GROUP BY 1 ORDER BY 2 DESC`,
      db.$queryRaw<{ id: string; sku: string; name: string; revenue: string; quantity: string }[]>`
        SELECT p.id, p.sku, p.name, SUM(l."lineNet")::text AS revenue, SUM(l.quantity)::text AS quantity
        FROM "InvoiceLine" l JOIN "Invoice" i ON i.id = l."invoiceId" JOIN "Product" p ON p.id = l."productId"
        WHERE i.status <> 'VOID' AND i."issueDate" > current_date - 30
        GROUP BY p.id ORDER BY SUM(l."lineNet") DESC LIMIT 5`,
      db.$queryRaw<{ productId: string; sku: string; name: string; warehouse: string; available: string; reorderPoint: string }[]>`
        SELECT p.id AS "productId", p.sku, p.name, w.name AS warehouse,
               (s."onHand" - s.reserved)::text AS available, p."reorderPoint"::text AS "reorderPoint"
        FROM "StockLevel" s JOIN "Product" p ON p.id = s."productId" JOIN "Warehouse" w ON w.id = s."warehouseId"
        WHERE p."isActive" AND p."reorderPoint" > 0 AND s."onHand" - s.reserved < p."reorderPoint"
        ORDER BY (s."onHand" - s.reserved) / NULLIF(p."reorderPoint", 0) ASC LIMIT 5`,
      db.$queryRaw<{ bucket: string; amount: string }[]>`
        SELECT b.bucket, COALESCE(SUM(i.total - i."amountPaid" - i."amountCredited"), 0)::text AS amount
        FROM (VALUES (1, 'Current'), (2, '1–30'), (3, '31–60'), (4, '61–90'), (5, '90+')) AS b(ord, bucket)
        LEFT JOIN "Invoice" i ON i.status IN ('ISSUED', 'PARTIALLY_PAID') AND b.bucket = CASE
          WHEN i."dueDate" >= current_date THEN 'Current'
          WHEN current_date - i."dueDate" <= 30 THEN '1–30'
          WHEN current_date - i."dueDate" <= 60 THEN '31–60'
          WHEN current_date - i."dueDate" <= 90 THEN '61–90' ELSE '90+' END
        GROUP BY b.ord, b.bucket ORDER BY b.ord`,
      db.$queryRaw<{ id: string; code: string; name: string; value: string; skus: bigint }[]>`
        SELECT w.id, w.code, w.name, COALESCE(SUM(s."onHand" * s."avgCost"), 0)::text AS value,
               COUNT(s."productId") FILTER (WHERE s."onHand" > 0) AS skus
        FROM "Warehouse" w LEFT JOIN "StockLevel" s ON s."warehouseId" = w.id
        WHERE w."isActive" GROUP BY w.id ORDER BY SUM(s."onHand" * s."avgCost") DESC NULLS LAST`,
      db.auditLog.findMany({
        where: { NOT: { action: { startsWith: 'auth.' } } },
        orderBy: { seq: 'desc' },
        take: 6,
        select: { id: true, action: true, entity: true, summary: true, createdAt: true, actor: { select: { name: true } } },
      }),
    ]);
    const k = kpi[0]!;
    return {
      kpis: {
        revenue30d: dec(k.rev30).toFixed(3),
        revenuePrev30d: dec(k.revPrev).toFixed(3),
        grossProfit30d: dec(k.rev30).minus(k.cost30).toFixed(3),
        openSalesOrders: num(k.openSo),
        openPurchaseOrders: num(k.openPo),
        inventoryValue: dec(k.invValue).toFixed(3),
        receivablesOpen: dec(k.arOpen).toFixed(3),
        receivablesOverdue: dec(k.arOverdue).toFixed(3),
        lowStockCount: num(k.lowCount),
      },
      revenueSeries: series.map((s) => ({ date: s.date.toISOString().slice(0, 10), revenue: num(s.revenue), cost: num(s.cost) })),
      salesByCategory: categories.map((c) => ({ name: c.name, value: num(c.value) })),
      topProducts: top.map((t) => ({ ...t, revenue: num(t.revenue), quantity: num(t.quantity) })),
      lowStock: low.map((l) => ({ ...l, available: num(l.available), reorderPoint: num(l.reorderPoint) })),
      receivablesAging: aging.map((a) => ({ bucket: a.bucket, amount: num(a.amount) })),
      warehouses: warehouses.map((w) => ({ ...w, value: num(w.value), skus: num(w.skus) })),
      recentActivity: activity.map((a) => ({ id: a.id, action: a.action, entity: a.entity, summary: a.summary, actor: a.actor?.name ?? null, createdAt: a.createdAt })),
    };
  }

  async overview(months: number) {
    const db = this.prisma;
    const [monthly, customers, products, valuation, suppliers, slow] = await Promise.all([
      db.$queryRaw<{ month: string; revenue: string; cost: string; orders: bigint }[]>`
        SELECT to_char(m, 'YYYY-MM') AS month,
               COALESCE(SUM(i.subtotal), 0)::text AS revenue, COALESCE(SUM(i."costTotal"), 0)::text AS cost,
               COUNT(i.id) AS orders
        FROM generate_series(date_trunc('month', current_date) - make_interval(months => ${months - 1}), date_trunc('month', current_date), interval '1 month') m
        LEFT JOIN "Invoice" i ON date_trunc('month', i."issueDate") = m AND i.status <> 'VOID'
        GROUP BY m ORDER BY m`,
      db.$queryRaw<{ id: string; name: string; revenue: string; invoices: bigint }[]>`
        SELECT c.id, c.name, SUM(i.subtotal)::text AS revenue, COUNT(*) AS invoices
        FROM "Invoice" i JOIN "Customer" c ON c.id = i."customerId"
        WHERE i.status <> 'VOID' AND i."issueDate" > current_date - make_interval(months => ${months})
        GROUP BY c.id ORDER BY SUM(i.subtotal) DESC LIMIT 10`,
      db.$queryRaw<{ id: string; sku: string; name: string; revenue: string; cost: string; quantity: string }[]>`
        SELECT p.id, p.sku, p.name, SUM(l."lineNet")::text AS revenue, SUM(l.quantity * l."unitCost")::text AS cost,
               SUM(l.quantity)::text AS quantity
        FROM "InvoiceLine" l JOIN "Invoice" i ON i.id = l."invoiceId" JOIN "Product" p ON p.id = l."productId"
        WHERE i.status <> 'VOID' AND i."issueDate" > current_date - make_interval(months => ${months})
        GROUP BY p.id ORDER BY SUM(l."lineNet") DESC LIMIT 10`,
      db.$queryRaw<{ name: string; value: string; units: string }[]>`
        SELECT COALESCE(c.name, 'Uncategorised') AS name, SUM(s."onHand" * s."avgCost")::text AS value, SUM(s."onHand")::text AS units
        FROM "StockLevel" s JOIN "Product" p ON p.id = s."productId" LEFT JOIN "Category" c ON c.id = p."categoryId"
        GROUP BY 1 HAVING SUM(s."onHand") > 0 ORDER BY SUM(s."onHand" * s."avgCost") DESC`,
      db.$queryRaw<{ id: string; name: string; spend: string; orders: bigint }[]>`
        SELECT s.id, s.name, SUM(po.subtotal)::text AS spend, COUNT(*) AS orders
        FROM "PurchaseOrder" po JOIN "Supplier" s ON s.id = po."supplierId"
        WHERE po.status <> 'CANCELLED' AND po.status <> 'DRAFT' AND po."orderDate" > current_date - make_interval(months => ${months})
        GROUP BY s.id ORDER BY SUM(po.subtotal) DESC LIMIT 8`,
      db.$queryRaw<{ id: string; sku: string; name: string; onHand: string; value: string; lastSale: Date | null }[]>`
        SELECT p.id, p.sku, p.name, SUM(s."onHand")::text AS "onHand", SUM(s."onHand" * s."avgCost")::text AS value,
               (SELECT MAX(i."issueDate") FROM "InvoiceLine" l JOIN "Invoice" i ON i.id = l."invoiceId" WHERE l."productId" = p.id AND i.status <> 'VOID') AS "lastSale"
        FROM "Product" p JOIN "StockLevel" s ON s."productId" = p.id
        GROUP BY p.id
        HAVING SUM(s."onHand") > 0 AND NOT EXISTS (
          SELECT 1 FROM "InvoiceLine" l JOIN "Invoice" i ON i.id = l."invoiceId"
          WHERE l."productId" = p.id AND i.status <> 'VOID' AND i."issueDate" > current_date - 60)
        ORDER BY SUM(s."onHand" * s."avgCost") DESC LIMIT 10`,
    ]);
    return {
      monthly: monthly.map((m) => ({ month: m.month, revenue: num(m.revenue), cost: num(m.cost), margin: num(m.revenue) - num(m.cost), invoices: num(m.orders) })),
      topCustomers: customers.map((c) => ({ ...c, revenue: num(c.revenue), invoices: num(c.invoices) })),
      topProducts: products.map((p) => ({ ...p, revenue: num(p.revenue), cost: num(p.cost), quantity: num(p.quantity), margin: num(p.revenue) ? (num(p.revenue) - num(p.cost)) / num(p.revenue) : 0 })),
      valuation: valuation.map((v) => ({ name: v.name, value: num(v.value), units: num(v.units) })),
      supplierSpend: suppliers.map((s) => ({ ...s, spend: num(s.spend), orders: num(s.orders) })),
      slowMovers: slow.map((s) => ({ ...s, onHand: num(s.onHand), value: num(s.value) })),
    };
  }
}
