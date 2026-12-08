import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { AdjustmentSchema, StockCountCreateSchema, StockCountEntrySchema, TransferSchema, WarehouseSchema } from '@ledgr/shared';
import { z } from 'zod';
import { RequirePermissions } from '../../common/auth/decorators';
import { listQuery, type ListQuery } from '../../common/http/pagination';
import { zod } from '../../common/http/zod';
import { InventoryService } from './inventory.service';

const StockQuery = z.object({
  q: z.string().trim().max(100).optional(),
  warehouseId: z.uuid().optional(),
  low: z.enum(['1', 'true']).optional().transform(Boolean),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).max(100_000).default(0),
});
const MovementQuery = z.object({
  productId: z.uuid().optional(),
  warehouseId: z.uuid().optional(),
  type: z.string().max(20).optional(),
});
const uuid = new ParseUUIDPipe();

@Controller()
export class InventoryController {
  constructor(private readonly inv: InventoryService) {}

  @Get('stock')
  @RequirePermissions('inventory.read')
  stock(@Query(zod(StockQuery)) q: z.infer<typeof StockQuery>) {
    return this.inv.stock(q);
  }

  @Get('stock/movements')
  @RequirePermissions('inventory.read')
  movements(@Query(listQuery()) q: ListQuery, @Query(zod(MovementQuery)) f: z.infer<typeof MovementQuery>) {
    return this.inv.movements({ ...q, ...f });
  }

  @Get('stock/batches')
  @RequirePermissions('inventory.read')
  batches(@Query('q') q?: string) {
    return this.inv.batches({ q: q?.slice(0, 100) });
  }

  @Get('warehouses')
  @RequirePermissions('inventory.read')
  warehouses() {
    return this.inv.warehouses();
  }

  @Post('warehouses')
  @RequirePermissions('warehouses.write')
  createWarehouse(@Body(zod(WarehouseSchema)) body: z.infer<typeof WarehouseSchema>) {
    return this.inv.saveWarehouse(null, body);
  }

  @Put('warehouses/:id')
  @RequirePermissions('warehouses.write')
  updateWarehouse(@Param('id', uuid) id: string, @Body(zod(WarehouseSchema)) body: z.infer<typeof WarehouseSchema>) {
    return this.inv.saveWarehouse(id, body);
  }

  @Get('transfers')
  @RequirePermissions('inventory.read')
  transfers(@Query(listQuery()) q: ListQuery) {
    return this.inv.listTransfers(q);
  }

  @Get('transfers/:id')
  @RequirePermissions('inventory.read')
  transfer(@Param('id', uuid) id: string) {
    return this.inv.getTransfer(id);
  }

  @Post('transfers')
  @RequirePermissions('inventory.write')
  createTransfer(@Body(zod(TransferSchema)) body: z.infer<typeof TransferSchema>) {
    return this.inv.createTransfer(body);
  }

  @Post('transfers/:id/dispatch')
  @RequirePermissions('inventory.write')
  dispatch(@Param('id', uuid) id: string) {
    return this.inv.dispatchTransfer(id);
  }

  @Post('transfers/:id/receive')
  @RequirePermissions('inventory.write')
  receive(@Param('id', uuid) id: string) {
    return this.inv.receiveTransfer(id);
  }

  @Post('transfers/:id/cancel')
  @RequirePermissions('inventory.write')
  cancel(@Param('id', uuid) id: string) {
    return this.inv.cancelTransfer(id);
  }

  @Get('adjustments')
  @RequirePermissions('inventory.read')
  adjustments(@Query(listQuery()) q: ListQuery) {
    return this.inv.listAdjustments(q);
  }

  @Post('adjustments')
  @RequirePermissions('inventory.write')
  createAdjustment(@Body(zod(AdjustmentSchema)) body: z.infer<typeof AdjustmentSchema>) {
    return this.inv.createAdjustment(body);
  }

  @Get('counts')
  @RequirePermissions('inventory.read')
  counts(@Query(listQuery()) q: ListQuery) {
    return this.inv.listCounts(q);
  }

  @Get('counts/:id')
  @RequirePermissions('inventory.read')
  count(@Param('id', uuid) id: string) {
    return this.inv.getCount(id);
  }

  @Post('counts')
  @RequirePermissions('inventory.write')
  createCount(@Body(zod(StockCountCreateSchema)) body: z.infer<typeof StockCountCreateSchema>) {
    return this.inv.createCount(body);
  }

  @Put('counts/:id/lines')
  @RequirePermissions('inventory.write')
  enter(@Param('id', uuid) id: string, @Body(zod(StockCountEntrySchema)) body: z.infer<typeof StockCountEntrySchema>) {
    return this.inv.enterCounts(id, body);
  }

  @Post('counts/:id/post')
  @RequirePermissions('inventory.write')
  post(@Param('id', uuid) id: string) {
    return this.inv.postCount(id);
  }
}
