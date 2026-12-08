import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { GoodsReceiptSchema, PurchaseOrderSchema, SupplierBillSchema, SupplierSchema } from '@ledgr/shared';
import type { z } from 'zod';
import { RequirePermissions } from '../../common/auth/decorators';
import { listQuery, type ListQuery } from '../../common/http/pagination';
import { zod } from '../../common/http/zod';
import { PurchasingService } from './purchasing.service';

const uuid = new ParseUUIDPipe();

@Controller()
export class PurchasingController {
  constructor(private readonly svc: PurchasingService) {}

  @Get('suppliers')
  @RequirePermissions('purchasing.read')
  suppliers(@Query(listQuery()) q: ListQuery) {
    return this.svc.listSuppliers(q);
  }

  @Get('suppliers/:id')
  @RequirePermissions('purchasing.read')
  supplier(@Param('id', uuid) id: string) {
    return this.svc.getSupplier(id);
  }

  @Post('suppliers')
  @RequirePermissions('purchasing.write')
  createSupplier(@Body(zod(SupplierSchema)) body: z.infer<typeof SupplierSchema>) {
    return this.svc.saveSupplier(null, body);
  }

  @Put('suppliers/:id')
  @RequirePermissions('purchasing.write')
  updateSupplier(@Param('id', uuid) id: string, @Body(zod(SupplierSchema)) body: z.infer<typeof SupplierSchema>) {
    return this.svc.saveSupplier(id, body);
  }

  @Get('purchase-orders')
  @RequirePermissions('purchasing.read')
  orders(@Query(listQuery()) q: ListQuery, @Query('supplierId') supplierId?: string) {
    return this.svc.listOrders({ ...q, supplierId: supplierId && /^[0-9a-f-]{36}$/i.test(supplierId) ? supplierId : undefined });
  }

  @Get('purchase-orders/:id')
  @RequirePermissions('purchasing.read')
  order(@Param('id', uuid) id: string) {
    return this.svc.getOrder(id);
  }

  @Post('purchase-orders')
  @RequirePermissions('purchasing.write')
  create(@Body(zod(PurchaseOrderSchema)) body: z.infer<typeof PurchaseOrderSchema>) {
    return this.svc.createOrder(body);
  }

  @Put('purchase-orders/:id')
  @RequirePermissions('purchasing.write')
  update(@Param('id', uuid) id: string, @Body(zod(PurchaseOrderSchema)) body: z.infer<typeof PurchaseOrderSchema>) {
    return this.svc.updateOrder(id, body);
  }

  @Post('purchase-orders/:id/approve')
  @RequirePermissions('purchasing.approve')
  approve(@Param('id', uuid) id: string) {
    return this.svc.transition(id, 'APPROVED');
  }

  @Post('purchase-orders/:id/cancel')
  @RequirePermissions('purchasing.write')
  cancel(@Param('id', uuid) id: string) {
    return this.svc.transition(id, 'CANCELLED');
  }

  @Get('goods-receipts')
  @RequirePermissions('purchasing.read')
  receipts(@Query(listQuery()) q: ListQuery) {
    return this.svc.listReceipts(q);
  }

  @Post('goods-receipts')
  @RequirePermissions('purchasing.write', 'inventory.write')
  receive(@Body(zod(GoodsReceiptSchema)) body: z.infer<typeof GoodsReceiptSchema>) {
    return this.svc.receive(body);
  }

  @Get('supplier-bills')
  @RequirePermissions('purchasing.read')
  bills(@Query(listQuery()) q: ListQuery) {
    return this.svc.listBills(q);
  }

  @Post('supplier-bills')
  @RequirePermissions('purchasing.write')
  createBill(@Body(zod(SupplierBillSchema)) body: z.infer<typeof SupplierBillSchema>) {
    return this.svc.createBill(body);
  }
}
