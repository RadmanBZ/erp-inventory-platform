import { Injectable } from '@nestjs/common';
import { VAT_RATES, type VatCategory } from '@ledgr/shared';
import type { CategorySchema, PriceListSchema, ProductSchema, UnitSchema } from '@ledgr/shared';
import type { z } from 'zod';
import { AuditService } from '../../common/audit/audit.service';
import { conflict, notFound } from '../../common/http/errors';
import { contains, cursorArgs, toPage, type ListQuery } from '../../common/http/pagination';
import { PrismaService } from '../../common/prisma/prisma.service';

export const vatRateOf = (category: string) => VAT_RATES[(category as VatCategory) ?? 'standard'] ?? 5;

@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /* ---------------- products ---------------- */
  async listProducts(q: ListQuery & { categoryId?: string; active?: boolean }) {
    const rows = await this.prisma.product.findMany({
      where: {
        ...(q.categoryId ? { categoryId: q.categoryId } : {}),
        ...(q.active !== undefined ? { isActive: q.active } : {}),
        ...(q.q ? { OR: [{ name: contains(q.q) }, { sku: contains(q.q) }, { barcode: q.q }] } : {}),
      },
      include: {
        category: { select: { id: true, name: true } },
        unit: { select: { code: true } },
        stockLevels: { select: { onHand: true, reserved: true } },
      },
      ...cursorArgs(q),
    });
    return toPage(
      rows.map(({ stockLevels, ...p }) => {
        const onHand = stockLevels.reduce((s, l) => s + Number(l.onHand), 0);
        const reserved = stockLevels.reduce((s, l) => s + Number(l.reserved), 0);
        return { ...p, onHand: onHand.toFixed(3), available: (onHand - reserved).toFixed(3), low: onHand - reserved < Number(p.reorderPoint) };
      }),
      q,
    );
  }

  async getProduct(id: string) {
    const p = await this.prisma.product.findUnique({
      where: { id },
      include: {
        category: true,
        unit: true,
        stockLevels: { include: { warehouse: { select: { id: true, code: true, name: true } } } },
        priceListItems: { include: { priceList: { select: { id: true, name: true } } } },
      },
    });
    if (!p) throw notFound('Product');
    const [movements, sales] = await Promise.all([
      this.prisma.stockMovement.findMany({
        where: { productId: id },
        orderBy: { id: 'desc' },
        take: 15,
        include: { warehouse: { select: { code: true } } },
      }),
      this.prisma.$queryRaw<{ month: string; quantity: string; revenue: string }[]>`
        SELECT to_char(date_trunc('month', i."issueDate"), 'YYYY-MM') AS month,
               SUM(l.quantity)::text AS quantity, SUM(l."lineNet")::text AS revenue
        FROM "InvoiceLine" l JOIN "Invoice" i ON i.id = l."invoiceId"
        WHERE l."productId" = ${id}::uuid AND i.status <> 'VOID' AND i."issueDate" > now() - interval '12 months'
        GROUP BY 1 ORDER BY 1`,
    ]);
    return { ...p, movements, sales };
  }

  saveProduct(id: string | null, input: z.infer<typeof ProductSchema>) {
    return this.prisma.tx(async (tx) => {
      const before = id ? await tx.product.findUnique({ where: { id } }) : null;
      if (id && !before) throw notFound('Product');
      const data = { ...input, barcode: input.barcode || null };
      const p = id ? await tx.product.update({ where: { id }, data }) : await tx.product.create({ data });
      await this.audit.record(tx, {
        action: id ? 'product.updated' : 'product.created',
        entity: 'Product',
        entityId: p.id,
        summary: `${id ? 'Updated' : 'Created'} product ${p.sku} · ${p.name}`,
        before: before ? { salePrice: before.salePrice, costPrice: before.costPrice, isActive: before.isActive } : undefined,
        after: { salePrice: p.salePrice, costPrice: p.costPrice, isActive: p.isActive },
      });
      return p;
    });
  }

  /** Price for a customer: their price list if it has the product, else the product sale price. */
  async priceFor(productIds: string[], customerId?: string | null) {
    const products = await this.prisma.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true, salePrice: true, vatCategory: true },
    });
    const customer = customerId
      ? await this.prisma.customer.findUnique({ where: { id: customerId }, select: { priceListId: true } })
      : null;
    const listItems = customer?.priceListId
      ? await this.prisma.priceListItem.findMany({ where: { priceListId: customer.priceListId, productId: { in: productIds } } })
      : [];
    const special = new Map(listItems.map((i) => [i.productId, i.price.toString()]));
    return new Map(
      products.map((p) => [p.id, { price: special.get(p.id) ?? p.salePrice.toString(), vatRate: String(vatRateOf(p.vatCategory)) }]),
    );
  }

  /* ---------------- categories & units ---------------- */
  categories() {
    return this.prisma.category.findMany({
      orderBy: { name: 'asc' },
      include: { parent: { select: { name: true } }, _count: { select: { products: true } } },
    });
  }

  saveCategory(id: string | null, input: z.infer<typeof CategorySchema>) {
    if (id && input.parentId === id) throw conflict('INVALID_PARENT', 'A category cannot be its own parent');
    return this.prisma.tx(async (tx) => {
      const c = id ? await tx.category.update({ where: { id }, data: input }) : await tx.category.create({ data: input });
      await this.audit.record(tx, { action: id ? 'category.updated' : 'category.created', entity: 'Category', entityId: c.id, summary: `Saved category ${c.name}` });
      return c;
    });
  }

  async deleteCategory(id: string) {
    await this.prisma.tx(async (tx) => {
      const c = await tx.category.delete({ where: { id } });
      await this.audit.record(tx, { action: 'category.deleted', entity: 'Category', entityId: id, summary: `Deleted category ${c.name}` });
    });
  }

  units() {
    return this.prisma.unit.findMany({ orderBy: { code: 'asc' }, include: { _count: { select: { products: true } } } });
  }

  saveUnit(id: string | null, input: z.infer<typeof UnitSchema>) {
    return this.prisma.tx(async (tx) => {
      const u = id ? await tx.unit.update({ where: { id }, data: input }) : await tx.unit.create({ data: input });
      await this.audit.record(tx, { action: 'unit.saved', entity: 'Unit', entityId: u.id, summary: `Saved unit ${u.code}` });
      return u;
    });
  }

  /* ---------------- price lists ---------------- */
  priceLists() {
    return this.prisma.priceList.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { items: true, customers: true } } },
    });
  }

  async priceList(id: string) {
    const pl = await this.prisma.priceList.findUnique({
      where: { id },
      include: { items: { include: { product: { select: { sku: true, name: true, salePrice: true } } } } },
    });
    if (!pl) throw notFound('Price list');
    return pl;
  }

  savePriceList(id: string | null, input: z.infer<typeof PriceListSchema>) {
    const { items, ...data } = input;
    return this.prisma.tx(async (tx) => {
      if (data.isDefault) await tx.priceList.updateMany({ where: { isDefault: true }, data: { isDefault: false } });
      const pl = id ? await tx.priceList.update({ where: { id }, data }) : await tx.priceList.create({ data });
      await tx.priceListItem.deleteMany({ where: { priceListId: pl.id } });
      if (items.length) await tx.priceListItem.createMany({ data: items.map((i) => ({ ...i, priceListId: pl.id })) });
      await this.audit.record(tx, {
        action: id ? 'pricelist.updated' : 'pricelist.created',
        entity: 'PriceList',
        entityId: pl.id,
        summary: `Saved price list ${pl.name} (${items.length} prices)`,
      });
      return pl;
    });
  }
}
