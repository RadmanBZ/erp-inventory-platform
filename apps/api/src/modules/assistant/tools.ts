import { dec, type Permission } from '@rayza/shared';
import type { PrismaService } from '../../common/prisma/prisma.service';

/** JSON-schema subset understood by both Gemini function calling and the fake planner. */
export interface ToolSpec {
  name: string;
  description: string;
  permission: Permission;
  parameters: { type: 'object'; properties: Record<string, { type: 'string' | 'integer'; description: string }>; required?: string[] };
  run: (db: PrismaService, args: Record<string, unknown>) => Promise<ToolResult>;
}

/** Tool output is data for the model *and* a ready-to-render visual for the UI. */
export interface ToolResult {
  summary: string;
  visual?:
    | { kind: 'table'; columns: string[]; rows: (string | number)[][] }
    | { kind: 'bars'; unit: string; data: { label: string; value: number }[] }
    | { kind: 'stat'; label: string; value: string; hint?: string };
}

const days = (v: unknown, def = 30) => Math.min(Math.max(Number(v) || def, 1), 365);
const limit = (v: unknown, def = 5) => Math.min(Math.max(Number(v) || def, 1), 20);
const text = (v: unknown) => String(v ?? '').trim().slice(0, 80);
const omr = (v: string | number) => `OMR ${Number(v).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 })}`;

/**
 * The assistant can only call these read-only, parameterised queries. It never writes SQL, so
 * prompt injection cannot read other tables or change data, and each tool re-checks the
 * caller's permission before running.
 */
export const TOOLS: ToolSpec[] = [
  {
    name: 'sales_summary',
    description: 'Revenue, cost of goods, gross margin and invoice count for the last N days.',
    permission: 'reports.read',
    parameters: { type: 'object', properties: { days: { type: 'integer', description: 'Look-back window in days, default 30' } } },
    async run(db, a) {
      const d = days(a.days);
      const [r] = await db.$queryRaw<{ revenue: string; cost: string; invoices: bigint }[]>`
        SELECT COALESCE(SUM(subtotal),0)::text AS revenue, COALESCE(SUM("costTotal"),0)::text AS cost, COUNT(*) AS invoices
        FROM "Invoice" WHERE status <> 'VOID' AND "issueDate" > current_date - ${d}::int`;
      const revenue = dec(r!.revenue);
      const margin = revenue.gt(0) ? revenue.minus(r!.cost).div(revenue).mul(100).toFixed(1) : '0.0';
      return {
        summary: `Last ${d} days: revenue ${omr(r!.revenue)}, cost ${omr(r!.cost)}, gross margin ${margin}%, ${r!.invoices} invoices.`,
        visual: { kind: 'stat', label: `Revenue · last ${d} days`, value: omr(r!.revenue), hint: `${margin}% gross margin · ${r!.invoices} invoices` },
      };
    },
  },
  {
    name: 'top_products',
    description: 'Best-selling products by net revenue in the last N days.',
    permission: 'reports.read',
    parameters: {
      type: 'object',
      properties: { days: { type: 'integer', description: 'Look-back window in days' }, limit: { type: 'integer', description: 'How many products' } },
    },
    async run(db, a) {
      const rows = await db.$queryRaw<{ name: string; revenue: string; qty: string }[]>`
        SELECT p.name, SUM(l."lineNet")::text AS revenue, SUM(l.quantity)::text AS qty
        FROM "InvoiceLine" l JOIN "Invoice" i ON i.id = l."invoiceId" JOIN "Product" p ON p.id = l."productId"
        WHERE i.status <> 'VOID' AND i."issueDate" > current_date - ${days(a.days)}::int
        GROUP BY p.name ORDER BY SUM(l."lineNet") DESC LIMIT ${limit(a.limit)}`;
      return {
        summary: rows.map((r, i) => `${i + 1}. ${r.name}: ${omr(r.revenue)} (${Number(r.qty)} units)`).join('\n') || 'No sales in that period.',
        visual: { kind: 'bars', unit: 'OMR', data: rows.map((r) => ({ label: r.name, value: Number(r.revenue) })) },
      };
    },
  },
  {
    name: 'top_customers',
    description: 'Customers with the highest net revenue in the last N days.',
    permission: 'reports.read',
    parameters: {
      type: 'object',
      properties: { days: { type: 'integer', description: 'Look-back window in days' }, limit: { type: 'integer', description: 'How many customers' } },
    },
    async run(db, a) {
      const rows = await db.$queryRaw<{ name: string; revenue: string }[]>`
        SELECT c.name, SUM(i.subtotal)::text AS revenue FROM "Invoice" i JOIN "Customer" c ON c.id = i."customerId"
        WHERE i.status <> 'VOID' AND i."issueDate" > current_date - ${days(a.days)}::int
        GROUP BY c.name ORDER BY SUM(i.subtotal) DESC LIMIT ${limit(a.limit)}`;
      return {
        summary: rows.map((r, i) => `${i + 1}. ${r.name}: ${omr(r.revenue)}`).join('\n') || 'No sales in that period.',
        visual: { kind: 'bars', unit: 'OMR', data: rows.map((r) => ({ label: r.name, value: Number(r.revenue) })) },
      };
    },
  },
  {
    name: 'low_stock',
    description: 'Products whose available stock is below their reorder point, per warehouse.',
    permission: 'inventory.read',
    parameters: { type: 'object', properties: {} },
    async run(db) {
      const rows = await db.$queryRaw<{ name: string; warehouse: string; available: string; reorder: string }[]>`
        SELECT p.name, w.name AS warehouse, (s."onHand" - s.reserved)::text AS available, p."reorderPoint"::text AS reorder
        FROM "StockLevel" s JOIN "Product" p ON p.id = s."productId" JOIN "Warehouse" w ON w.id = s."warehouseId"
        WHERE p."isActive" AND p."reorderPoint" > 0 AND s."onHand" - s.reserved < p."reorderPoint"
        ORDER BY (s."onHand" - s.reserved) / p."reorderPoint" LIMIT 15`;
      return {
        summary: rows.length ? rows.map((r) => `${r.name} at ${r.warehouse}: ${Number(r.available)} available, reorder point ${Number(r.reorder)}`).join('\n') : 'Nothing is below its reorder point.',
        visual: { kind: 'table', columns: ['Product', 'Warehouse', 'Available', 'Reorder at'], rows: rows.map((r) => [r.name, r.warehouse, Number(r.available), Number(r.reorder)]) },
      };
    },
  },
  {
    name: 'stock_of_product',
    description: 'On-hand and available quantity of a product in every warehouse. Search by name or SKU.',
    permission: 'inventory.read',
    parameters: { type: 'object', properties: { query: { type: 'string', description: 'Product name or SKU' } }, required: ['query'] },
    async run(db, a) {
      const q = `%${text(a.query)}%`;
      const rows = await db.$queryRaw<{ name: string; warehouse: string; onHand: string; available: string }[]>`
        SELECT p.name, w.name AS warehouse, s."onHand"::text AS "onHand", (s."onHand" - s.reserved)::text AS available
        FROM "StockLevel" s JOIN "Product" p ON p.id = s."productId" JOIN "Warehouse" w ON w.id = s."warehouseId"
        WHERE p.name ILIKE ${q} OR p.sku ILIKE ${q} ORDER BY p.name, w.name LIMIT 20`;
      return {
        summary: rows.length ? rows.map((r) => `${r.name} @ ${r.warehouse}: ${Number(r.onHand)} on hand, ${Number(r.available)} available`).join('\n') : `No product matches "${text(a.query)}".`,
        visual: { kind: 'table', columns: ['Product', 'Warehouse', 'On hand', 'Available'], rows: rows.map((r) => [r.name, r.warehouse, Number(r.onHand), Number(r.available)]) },
      };
    },
  },
  {
    name: 'overdue_receivables',
    description: 'Customers with overdue unpaid invoices and how much they owe.',
    permission: 'finance.read',
    parameters: { type: 'object', properties: {} },
    async run(db) {
      const rows = await db.$queryRaw<{ name: string; overdue: string; invoices: bigint; oldest: number }[]>`
        SELECT c.name, SUM(i.total - i."amountPaid" - i."amountCredited")::text AS overdue, COUNT(*) AS invoices,
               MAX(current_date - i."dueDate") AS oldest
        FROM "Invoice" i JOIN "Customer" c ON c.id = i."customerId"
        WHERE i.status IN ('ISSUED','PARTIALLY_PAID') AND i."dueDate" < current_date
        GROUP BY c.name ORDER BY SUM(i.total - i."amountPaid" - i."amountCredited") DESC LIMIT 10`;
      return {
        summary: rows.length ? rows.map((r) => `${r.name}: ${omr(r.overdue)} across ${r.invoices} invoices, oldest ${r.oldest} days late`).join('\n') : 'No overdue invoices.',
        visual: { kind: 'bars', unit: 'OMR', data: rows.map((r) => ({ label: r.name, value: Number(r.overdue) })) },
      };
    },
  },
  {
    name: 'inventory_value',
    description: 'Inventory value at average cost per warehouse.',
    permission: 'inventory.read',
    parameters: { type: 'object', properties: {} },
    async run(db) {
      const rows = await db.$queryRaw<{ name: string; value: string }[]>`
        SELECT w.name, COALESCE(SUM(s."onHand" * s."avgCost"),0)::text AS value
        FROM "Warehouse" w LEFT JOIN "StockLevel" s ON s."warehouseId" = w.id GROUP BY w.name ORDER BY 2 DESC`;
      const total = rows.reduce((s, r) => s + Number(r.value), 0);
      return {
        summary: `Total ${omr(total)}. ` + rows.map((r) => `${r.name}: ${omr(r.value)}`).join(', '),
        visual: { kind: 'bars', unit: 'OMR', data: rows.map((r) => ({ label: r.name, value: Number(r.value) })) },
      };
    },
  },
  {
    name: 'order_status',
    description: 'Status, customer, total and delivery progress of a sales order by its number (e.g. SO-2026-00012).',
    permission: 'sales.read',
    parameters: { type: 'object', properties: { number: { type: 'string', description: 'Sales order number' } }, required: ['number'] },
    async run(db, a) {
      const so = await db.salesOrder.findFirst({
        where: { number: { equals: text(a.number), mode: 'insensitive' } },
        include: { customer: { select: { name: true } }, lines: { select: { quantity: true, deliveredQty: true } } },
      });
      if (!so) return { summary: `No sales order ${text(a.number)}.` };
      const ordered = so.lines.reduce((s, l) => s + Number(l.quantity), 0);
      const delivered = so.lines.reduce((s, l) => s + Number(l.deliveredQty), 0);
      return {
        summary: `${so.number} for ${so.customer.name} is ${so.status.toLowerCase().replace('_', ' ')}; total ${omr(so.total.toString())}; ${delivered}/${ordered} units delivered.`,
        visual: { kind: 'stat', label: `${so.number} · ${so.customer.name}`, value: so.status.replace('_', ' '), hint: `${delivered}/${ordered} units delivered · ${omr(so.total.toString())}` },
      };
    },
  },
];
