import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query, Res } from '@nestjs/common';
import {
  CreditNoteSchema,
  CustomerSchema,
  DeliverySchema,
  InvoiceFromOrderSchema,
  QuotationSchema,
  SalesOrderSchema,
} from '@rayza/shared';
import type { Response } from 'express';
import { z } from 'zod';
import { RequirePermissions } from '../../common/auth/decorators';
import { listQuery, type ListQuery } from '../../common/http/pagination';
import { zod } from '../../common/http/zod';
import { InvoicePdfService } from './invoice-pdf.service';
import { SalesService } from './sales.service';

const uuid = new ParseUUIDPipe();
const ConvertSchema = z.object({ warehouseId: z.uuid() });
const VoidSchema = z.object({ reason: z.string().trim().min(3).max(300) });
const InvoiceFilter = z.object({ overdue: z.enum(['1', 'true']).optional().transform(Boolean), customerId: z.uuid().optional() });

@Controller()
export class SalesController {
  constructor(
    private readonly sales: SalesService,
    private readonly pdf: InvoicePdfService,
  ) {}

  /* customers */
  @Get('customers')
  @RequirePermissions('sales.read')
  customers(@Query(listQuery()) q: ListQuery) {
    return this.sales.listCustomers(q);
  }

  @Get('customers/:id')
  @RequirePermissions('sales.read')
  customer(@Param('id', uuid) id: string) {
    return this.sales.getCustomer(id);
  }

  @Post('customers')
  @RequirePermissions('sales.write')
  createCustomer(@Body(zod(CustomerSchema)) body: z.infer<typeof CustomerSchema>) {
    return this.sales.saveCustomer(null, body);
  }

  @Put('customers/:id')
  @RequirePermissions('sales.write')
  updateCustomer(@Param('id', uuid) id: string, @Body(zod(CustomerSchema)) body: z.infer<typeof CustomerSchema>) {
    return this.sales.saveCustomer(id, body);
  }

  /* quotations */
  @Get('quotations')
  @RequirePermissions('sales.read')
  quotations(@Query(listQuery()) q: ListQuery) {
    return this.sales.listQuotations(q);
  }

  @Get('quotations/:id')
  @RequirePermissions('sales.read')
  quotation(@Param('id', uuid) id: string) {
    return this.sales.getQuotation(id);
  }

  @Post('quotations')
  @RequirePermissions('sales.write')
  createQuotation(@Body(zod(QuotationSchema)) body: z.infer<typeof QuotationSchema>) {
    return this.sales.createQuotation(body);
  }

  @Post('quotations/:id/send')
  @RequirePermissions('sales.write')
  sendQuotation(@Param('id', uuid) id: string) {
    return this.sales.setQuotationStatus(id, 'SENT');
  }

  @Post('quotations/:id/reject')
  @RequirePermissions('sales.write')
  rejectQuotation(@Param('id', uuid) id: string) {
    return this.sales.setQuotationStatus(id, 'REJECTED');
  }

  @Post('quotations/:id/convert')
  @RequirePermissions('sales.write')
  convert(@Param('id', uuid) id: string, @Body(zod(ConvertSchema)) body: z.infer<typeof ConvertSchema>) {
    return this.sales.convertQuotation(id, body.warehouseId);
  }

  /* sales orders */
  @Get('sales-orders')
  @RequirePermissions('sales.read')
  orders(@Query(listQuery()) q: ListQuery) {
    return this.sales.listOrders(q);
  }

  @Get('sales-orders/:id')
  @RequirePermissions('sales.read')
  order(@Param('id', uuid) id: string) {
    return this.sales.getOrder(id);
  }

  @Post('sales-orders')
  @RequirePermissions('sales.write')
  createOrder(@Body(zod(SalesOrderSchema)) body: z.infer<typeof SalesOrderSchema>) {
    return this.sales.createOrder(body);
  }

  @Put('sales-orders/:id')
  @RequirePermissions('sales.write')
  updateOrder(@Param('id', uuid) id: string, @Body(zod(SalesOrderSchema)) body: z.infer<typeof SalesOrderSchema>) {
    return this.sales.updateOrder(id, body);
  }

  @Post('sales-orders/:id/confirm')
  @RequirePermissions('sales.write')
  confirm(@Param('id', uuid) id: string) {
    return this.sales.confirmOrder(id);
  }

  @Post('sales-orders/:id/cancel')
  @RequirePermissions('sales.write')
  cancel(@Param('id', uuid) id: string) {
    return this.sales.cancelOrder(id);
  }

  /* deliveries */
  @Get('deliveries')
  @RequirePermissions('sales.read')
  deliveries(@Query(listQuery()) q: ListQuery) {
    return this.sales.listDeliveries(q);
  }

  @Post('deliveries')
  @RequirePermissions('sales.write', 'inventory.write')
  deliver(@Body(zod(DeliverySchema)) body: z.infer<typeof DeliverySchema>) {
    return this.sales.deliver(body);
  }

  /* invoices */
  @Get('invoices')
  @RequirePermissions('sales.read')
  invoices(@Query(listQuery()) q: ListQuery, @Query(zod(InvoiceFilter)) f: z.infer<typeof InvoiceFilter>) {
    return this.sales.listInvoices({ ...q, overdue: f.overdue });
  }

  @Get('invoices/:id')
  @RequirePermissions('sales.read')
  invoice(@Param('id', uuid) id: string) {
    return this.sales.getInvoice(id);
  }

  @Get('invoices/:id/pdf')
  @RequirePermissions('sales.read')
  async invoicePdf(@Param('id', uuid) id: string, @Res() res: Response) {
    const inv = await this.sales.getInvoice(id);
    const buf = await this.pdf.render(inv);
    res
      .status(200)
      .setHeader('Content-Type', 'application/pdf')
      .setHeader('Content-Disposition', `inline; filename="${inv.number}.pdf"`)
      .setHeader('Content-Length', buf.length)
      .end(buf);
  }

  @Post('invoices')
  @RequirePermissions('invoices.issue')
  createInvoice(@Body(zod(InvoiceFromOrderSchema)) body: z.infer<typeof InvoiceFromOrderSchema>) {
    return this.sales.invoiceOrder(body);
  }

  @Post('invoices/:id/void')
  @RequirePermissions('invoices.issue')
  voidInvoice(@Param('id', uuid) id: string, @Body(zod(VoidSchema)) body: z.infer<typeof VoidSchema>) {
    return this.sales.voidInvoice(id, body.reason);
  }

  /* credit notes */
  @Get('credit-notes')
  @RequirePermissions('sales.read')
  creditNotes(@Query(listQuery()) q: ListQuery) {
    return this.sales.listCreditNotes(q);
  }

  @Post('credit-notes')
  @RequirePermissions('invoices.issue')
  createCreditNote(@Body(zod(CreditNoteSchema)) body: z.infer<typeof CreditNoteSchema>) {
    return this.sales.createCreditNote(body);
  }
}
