import { Injectable, Logger } from '@nestjs/common';
import type { AuthUser } from '../../common/http/request-context';
import { PrismaService } from '../../common/prisma/prisma.service';
import { env } from '../../config/env';
import { FakeLlm, GeminiLlm, type LlmPort } from './llm';
import { TOOLS, type ToolResult } from './tools';

export interface AssistantReply {
  answer: string;
  provider: string;
  tools: { name: string; args: Record<string, unknown> }[];
  visuals: NonNullable<ToolResult['visual']>[];
  ms: number;
}

@Injectable()
export class AssistantService {
  private readonly logger = new Logger(AssistantService.name);
  private readonly llm: LlmPort = env().LLM_PROVIDER === 'gemini' ? new GeminiLlm() : new FakeLlm();
  private readonly fallback = new FakeLlm();

  constructor(private readonly prisma: PrismaService) {}

  async ask(question: string, user: AuthUser): Promise<AssistantReply> {
    const started = Date.now();
    // The model only ever sees tools this user is allowed to run.
    const tools = TOOLS.filter((t) => user.permissions.has(t.permission));
    let llm = this.llm;
    let calls;
    try {
      calls = await llm.plan(question, tools);
    } catch (e) {
      this.logger.warn(`LLM planning failed, using offline planner: ${(e as Error).message}`);
      llm = this.fallback;
      calls = await llm.plan(question, tools);
    }

    const executed: { name: string; args: Record<string, unknown>; result: string }[] = [];
    const visuals: NonNullable<ToolResult['visual']>[] = [];
    for (const call of calls) {
      const tool = tools.find((t) => t.name === call.name);
      if (!tool) continue;
      const out = await tool.run(this.prisma, call.args ?? {});
      executed.push({ ...call, result: out.summary });
      if (out.visual) visuals.push(out.visual);
    }

    let answer: string;
    try {
      answer = await llm.answer(question, executed);
    } catch (e) {
      this.logger.warn(`LLM answer failed: ${(e as Error).message}`);
      answer = await this.fallback.answer(question, executed);
    }
    return { answer, provider: llm.name, tools: executed.map(({ name, args }) => ({ name, args })), visuals, ms: Date.now() - started };
  }

  suggestions(user: AuthUser) {
    const all = [
      { q: 'What was our revenue and margin in the last 30 days?', p: 'reports.read' },
      { q: 'Top 5 products this month', p: 'reports.read' },
      { q: 'Which customers are overdue?', p: 'finance.read' },
      { q: 'What is running low on stock?', p: 'inventory.read' },
      { q: 'How many Basmati rice do we have?', p: 'inventory.read' },
      { q: 'Inventory value by warehouse', p: 'inventory.read' },
    ] as const;
    return all.filter((s) => user.permissions.has(s.p)).map((s) => s.q);
  }
}
