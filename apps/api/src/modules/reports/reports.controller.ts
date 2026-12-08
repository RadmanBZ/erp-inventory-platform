import { Controller, Get, Query } from '@nestjs/common';
import { z } from 'zod';
import { RequirePermissions } from '../../common/auth/decorators';
import { zod } from '../../common/http/zod';
import { ReportsService } from './reports.service';

const Range = z.object({ months: z.coerce.number().int().min(1).max(24).default(12) });

@Controller()
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('dashboard')
  @RequirePermissions('dashboard.read')
  dashboard() {
    return this.reports.dashboard();
  }

  @Get('reports/overview')
  @RequirePermissions('reports.read')
  overview(@Query(zod(Range)) q: z.infer<typeof Range>) {
    return this.reports.overview(q.months);
  }
}
