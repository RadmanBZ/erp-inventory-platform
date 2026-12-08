import { Injectable, Logger, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { env } from '../../config/env';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService, type Tx } from '../../common/prisma/prisma.service';

export const CRM_ORDER_TOPIC = 'crm.order.upsert';
const MAX_ATTEMPTS = 8;
const BATCH = 25;

export interface CrmOrderPayload {
  ref: string;
  status: string;
  eta: string | null;
  total: string;
}

/**
 * Transactional outbox. Business code enqueues events in its own transaction; a background
 * loop delivers them with exponential backoff. Delivery is at-least-once, which is safe because
 * the CRM endpoint (PUT /crm/orders) is an idempotent upsert keyed by order reference.
 */
@Injectable()
export class OutboxService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(OutboxService.name);
  private timer?: NodeJS.Timeout;
  private running = false;

  constructor(private readonly prisma: PrismaService) {}

  enqueue(tx: Tx, topic: string, aggregateId: string, payload: object) {
    return tx.outboxEvent.create({ data: { topic, aggregateId, payload: payload as Prisma.InputJsonValue } });
  }

  get enabled() {
    return Boolean(env().CRM_BASE_URL && env().CRM_API_TOKEN);
  }

  onModuleInit() {
    if (env().NODE_ENV === 'test') return;
    this.timer = setInterval(() => void this.tick(), 5_000);
    this.timer.unref();
  }

  onApplicationShutdown() {
    if (this.timer) clearInterval(this.timer);
  }

  /**
   * Claim a batch with SKIP LOCKED (pushing its next attempt a minute out as a lease), then
   * deliver outside the transaction so no database connection is held during HTTP calls.
   * Several API replicas can run this loop without sending the same event concurrently.
   */
  async tick(): Promise<number> {
    if (this.running || !this.enabled) return 0;
    this.running = true;
    try {
      const events = await this.prisma.$queryRaw<{ id: string; topic: string; payload: CrmOrderPayload; attempts: number }[]>`
        UPDATE "OutboxEvent" SET "nextAttemptAt" = now() + interval '60 seconds'
        WHERE id IN (
          SELECT id FROM "OutboxEvent"
          WHERE status = 'PENDING' AND "nextAttemptAt" <= now()
          ORDER BY "createdAt" LIMIT ${BATCH} FOR UPDATE SKIP LOCKED)
        RETURNING id, topic, payload, attempts`;
      for (const e of events) {
        try {
          await this.deliver(e.topic, e.payload);
          await this.prisma.outboxEvent.update({
            where: { id: e.id },
            data: { status: 'SENT', sentAt: new Date(), attempts: e.attempts + 1, lastError: null },
          });
        } catch (err) {
          const attempts = e.attempts + 1;
          const backoff = Math.min(2 ** attempts * 5_000, 3_600_000);
          await this.prisma.outboxEvent.update({
            where: { id: e.id },
            data: {
              attempts,
              status: attempts >= MAX_ATTEMPTS ? 'FAILED' : 'PENDING',
              nextAttemptAt: new Date(Date.now() + backoff),
              lastError: String((err as Error).message).slice(0, 500),
            },
          });
          this.logger.warn(`Outbox ${e.id} attempt ${attempts} failed: ${(err as Error).message}`);
        }
      }
      return events.length;
    } finally {
      this.running = false;
    }
  }

  private async deliver(topic: string, payload: CrmOrderPayload) {
    if (topic !== CRM_ORDER_TOPIC) throw new Error(`Unknown topic ${topic}`);
    const res = await fetch(new URL('/crm/orders', env().CRM_BASE_URL), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env().CRM_API_TOKEN}` },
      body: JSON.stringify([payload]),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) throw new Error(`CRM responded ${res.status}`);
  }

  async stats() {
    const [groups, recent] = await Promise.all([
      this.prisma.outboxEvent.groupBy({ by: ['status'], _count: true }),
      this.prisma.outboxEvent.findMany({ orderBy: { createdAt: 'desc' }, take: 30 }),
    ]);
    return {
      enabled: this.enabled,
      target: env().CRM_BASE_URL ?? null,
      counts: Object.fromEntries(groups.map((g) => [g.status, g._count])),
      recent,
    };
  }

  async retry(id: string) {
    await this.prisma.outboxEvent.update({ where: { id }, data: { status: 'PENDING', nextAttemptAt: new Date(), attempts: 0 } });
  }
}
