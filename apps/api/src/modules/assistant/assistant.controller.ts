import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AssistantQuestionSchema } from '@ledgr/shared';
import type { z } from 'zod';
import { CurrentUser, RequirePermissions } from '../../common/auth/decorators';
import type { AuthUser } from '../../common/http/request-context';
import { zod } from '../../common/http/zod';
import { AssistantService } from './assistant.service';

@Controller('assistant')
export class AssistantController {
  constructor(private readonly assistant: AssistantService) {}

  @Get('suggestions')
  @RequirePermissions('assistant.use')
  suggestions(@CurrentUser() user: AuthUser) {
    return this.assistant.suggestions(user);
  }

  @Post('ask')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @RequirePermissions('assistant.use')
  ask(@CurrentUser() user: AuthUser, @Body(zod(AssistantQuestionSchema)) body: z.infer<typeof AssistantQuestionSchema>) {
    return this.assistant.ask(body.question, user);
  }
}
