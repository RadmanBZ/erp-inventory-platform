import { Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { RequirePermissions } from '../../common/auth/decorators';
import { OutboxService } from './outbox.service';

@Controller('integrations')
export class IntegrationsController {
  constructor(private readonly outbox: OutboxService) {}

  @Get('outbox')
  @RequirePermissions('admin.settings')
  stats() {
    return this.outbox.stats();
  }

  @Post('outbox/:id/retry')
  @HttpCode(204)
  @RequirePermissions('admin.settings')
  retry(@Param('id', ParseUUIDPipe) id: string) {
    return this.outbox.retry(id);
  }

  @Post('outbox/flush')
  @RequirePermissions('admin.settings')
  async flush() {
    return { processed: await this.outbox.tick() };
  }
}
