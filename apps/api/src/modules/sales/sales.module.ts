import { Module } from '@nestjs/common';
import { InvoicePdfService } from './invoice-pdf.service';
import { SalesController } from './sales.controller';
import { SalesService } from './sales.service';

@Module({ controllers: [SalesController], providers: [SalesService, InvoicePdfService], exports: [SalesService] })
export class SalesModule {}
