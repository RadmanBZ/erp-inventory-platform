import { createHash } from 'node:crypto';
import { CallHandler, ExecutionContext, HttpStatus, Injectable, NestInterceptor } from '@nestjs/common';
import type { Request, Response } from 'express';
import { from, Observable, of, switchMap, tap, catchError, throwError } from 'rxjs';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { conflict, badRequest } from './errors';
import type { AuthUser } from './request-context';

const KEY_RE = /^[\w-]{16,80}$/;
const TTL_MS = 24 * 3_600_000;

/**
 * Idempotent POSTs. A client that retries with the same Idempotency-Key gets the stored
 * response instead of creating a second invoice or payment. A key is reserved before the
 * handler runs, so two concurrent retries cannot both execute.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(private readonly prisma: PrismaService) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const res = ctx.switchToHttp().getResponse<Response>();
    const key = req.headers['idempotency-key'];
    if (req.method !== 'POST' || typeof key !== 'string' || !req.user) return next.handle();
    if (!KEY_RE.test(key)) throw badRequest('INVALID_IDEMPOTENCY_KEY', 'Idempotency-Key must be 16-80 URL-safe characters');

    const scoped = `${req.user.id}:${key}`;
    const requestHash = createHash('sha256').update(`${req.method} ${req.path} ${JSON.stringify(req.body ?? null)}`).digest('hex');

    return from(this.reserve(scoped, req, requestHash)).pipe(
      switchMap((existing) => {
        if (existing) {
          if (existing.requestHash !== requestHash) {
            throw badRequest('IDEMPOTENCY_MISMATCH', 'This Idempotency-Key was used for a different request');
          }
          if (existing.status === 0) throw conflict('IN_PROGRESS', 'The original request is still being processed');
          res.status(existing.status).setHeader('Idempotent-Replay', 'true');
          return of(existing.response);
        }
        return next.handle().pipe(
          tap((body) => {
            void this.prisma.idempotencyKey.update({
              where: { key: scoped },
              data: { status: res.statusCode || HttpStatus.OK, response: (body ?? null) as Prisma.InputJsonValue },
            }).catch(() => undefined);
          }),
          catchError((err) => {
            void this.prisma.idempotencyKey.delete({ where: { key: scoped } }).catch(() => undefined);
            return throwError(() => err);
          }),
        );
      }),
    );
  }

  private async reserve(key: string, req: Request & { user?: AuthUser }, requestHash: string) {
    await this.prisma.idempotencyKey.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - TTL_MS) } } });
    const inserted = await this.prisma.$executeRaw`
      INSERT INTO "IdempotencyKey" ("key", "userId", "method", "path", "requestHash", "status", "response")
      VALUES (${key}, ${req.user!.id}::uuid, ${req.method}, ${req.path}, ${requestHash}, 0, 'null'::jsonb)
      ON CONFLICT ("key") DO NOTHING`;
    if (inserted === 1) return null;
    return this.prisma.idempotencyKey.findUnique({ where: { key } });
  }
}
