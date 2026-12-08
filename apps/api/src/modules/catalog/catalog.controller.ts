import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { CategorySchema, PriceListSchema, ProductSchema, UnitSchema } from '@rayza/shared';
import { z } from 'zod';
import { RequirePermissions } from '../../common/auth/decorators';
import { listQuery, type ListQuery } from '../../common/http/pagination';
import { zod } from '../../common/http/zod';
import { CatalogService } from './catalog.service';

const uuid = new ParseUUIDPipe();
const ProductFilter = z.object({
  categoryId: z.uuid().optional(),
  active: z.enum(['true', 'false']).optional().transform((v) => (v === undefined ? undefined : v === 'true')),
});
const PriceQuery = z.object({ productIds: z.string().max(4000).transform((s) => s.split(',').filter(Boolean)), customerId: z.uuid().optional() });

@Controller()
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('products')
  @RequirePermissions('catalog.read')
  products(@Query(listQuery()) q: ListQuery, @Query(zod(ProductFilter)) f: z.infer<typeof ProductFilter>) {
    return this.catalog.listProducts({ ...q, ...f });
  }

  @Get('products/:id')
  @RequirePermissions('catalog.read')
  product(@Param('id', uuid) id: string) {
    return this.catalog.getProduct(id);
  }

  @Post('products')
  @RequirePermissions('catalog.write')
  createProduct(@Body(zod(ProductSchema)) body: z.infer<typeof ProductSchema>) {
    return this.catalog.saveProduct(null, body);
  }

  @Put('products/:id')
  @RequirePermissions('catalog.write')
  updateProduct(@Param('id', uuid) id: string, @Body(zod(ProductSchema)) body: z.infer<typeof ProductSchema>) {
    return this.catalog.saveProduct(id, body);
  }

  @Get('pricing')
  @RequirePermissions('sales.read')
  async pricing(@Query(zod(PriceQuery)) q: z.infer<typeof PriceQuery>) {
    return Object.fromEntries(await this.catalog.priceFor(q.productIds.slice(0, 200), q.customerId));
  }

  @Get('categories')
  @RequirePermissions('catalog.read')
  categories() {
    return this.catalog.categories();
  }

  @Post('categories')
  @RequirePermissions('catalog.write')
  createCategory(@Body(zod(CategorySchema)) body: z.infer<typeof CategorySchema>) {
    return this.catalog.saveCategory(null, body);
  }

  @Put('categories/:id')
  @RequirePermissions('catalog.write')
  updateCategory(@Param('id', uuid) id: string, @Body(zod(CategorySchema)) body: z.infer<typeof CategorySchema>) {
    return this.catalog.saveCategory(id, body);
  }

  @Delete('categories/:id')
  @HttpCode(204)
  @RequirePermissions('catalog.write')
  deleteCategory(@Param('id', uuid) id: string) {
    return this.catalog.deleteCategory(id);
  }

  @Get('units')
  @RequirePermissions('catalog.read')
  units() {
    return this.catalog.units();
  }

  @Post('units')
  @RequirePermissions('catalog.write')
  createUnit(@Body(zod(UnitSchema)) body: z.infer<typeof UnitSchema>) {
    return this.catalog.saveUnit(null, body);
  }

  @Put('units/:id')
  @RequirePermissions('catalog.write')
  updateUnit(@Param('id', uuid) id: string, @Body(zod(UnitSchema)) body: z.infer<typeof UnitSchema>) {
    return this.catalog.saveUnit(id, body);
  }

  @Get('price-lists')
  @RequirePermissions('catalog.read')
  priceLists() {
    return this.catalog.priceLists();
  }

  @Get('price-lists/:id')
  @RequirePermissions('catalog.read')
  priceList(@Param('id', uuid) id: string) {
    return this.catalog.priceList(id);
  }

  @Post('price-lists')
  @RequirePermissions('catalog.write')
  createPriceList(@Body(zod(PriceListSchema)) body: z.infer<typeof PriceListSchema>) {
    return this.catalog.savePriceList(null, body);
  }

  @Put('price-lists/:id')
  @RequirePermissions('catalog.write')
  updatePriceList(@Param('id', uuid) id: string, @Body(zod(PriceListSchema)) body: z.infer<typeof PriceListSchema>) {
    return this.catalog.savePriceList(id, body);
  }
}
