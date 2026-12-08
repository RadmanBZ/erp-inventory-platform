import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { PaymentSchema } from '@ledgr/shared';
import { z } from 'zod';
import { RequirePermissions } from '../../common/auth/decorators';
import { listQuery, type ListQuery } from '../../common/http/pagination';
import { zod } from '../../common/http/zod';
import { FinanceService } from './finance.service';

const VatQuery = z
  .object({ from: z.coerce.date(), to: z.coerce.date() })
  .refine((v) => v.from <= v.to && v.to.getTime() - v.from.getTime() <= 400 * 86_400_000, 'Period must be under 13 months');
const Direction = z.object({ direction: z.enum(['IN', 'OUT']).optional() });

@Controller()
export class FinanceController {
  constructor(private readonly finance: FinanceService) {}

  @Get('payments')
  @RequirePermissions('finance.read')
  payments(@Query(listQuery()) q: ListQuery, @Query(zod(Direction)) d: z.infer<typeof Direction>) {
    return this.finance.listPayments({ ...q, ...d });
  }

  @Post('payments')
  @RequirePermissions('finance.write')
  record(@Body(zod(PaymentSchema)) body: z.infer<typeof PaymentSchema>) {
    return this.finance.recordPayment(body);
  }

  @Get('receivables')
  @RequirePermissions('finance.read')
  receivables() {
    return this.finance.receivables();
  }

  @Get('payables')
  @RequirePermissions('finance.read')
  payables() {
    return this.finance.payables();
  }

  @Get('vat-return')
  @RequirePermissions('finance.read')
  vat(@Query(zod(VatQuery)) q: z.infer<typeof VatQuery>) {
    return this.finance.vatReturn(q.from, q.to);
  }
}
