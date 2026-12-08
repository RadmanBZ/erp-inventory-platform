import { Global, Module } from '@nestjs/common';
import { IntegrationsController } from './integrations.controller';
import { OutboxService } from './outbox.service';

@Global()
@Module({ controllers: [IntegrationsController], providers: [OutboxService], exports: [OutboxService] })
export class IntegrationsModule {}
