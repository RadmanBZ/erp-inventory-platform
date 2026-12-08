import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { RequestContext } from '../http/request-context';
import { PrismaService, type Tx } from '../prisma/prisma.service';

export interface AuditEntry {
  action: string;
  entity: string;
  entityId?: string | null;
  summary: string;
  before?: unknown;
  after?: unknown;
  actorId?: string | null;
}

const AUDIT_LOCK = 0x1ed6a; // advisory lock key that serialises the hash chain

/** Key-sorted JSON so the hash survives jsonb's key reordering on read-back. */
function canonical(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v ?? null);
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`)
    .join(',')}}`;
}

export function auditHash(prev: string | null, r: { action: string; entity: string; entityId: string | null; actorId: string | null; before: unknown; after: unknown; createdAt: Date }) {
  return createHash('sha256')
    .update(canonical([prev, r.action, r.entity, r.entityId, r.actorId, r.before ?? null, r.after ?? null, r.createdAt.toISOString()]))
    .digest('hex');
}

const json = (v: unknown) =>
  v === undefined ? undefined : (JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue);

/**
 * Append-only, hash-chained audit trail. Called inside the same transaction as the change it
 * describes, so a rolled-back change leaves no audit row and a committed one always has one.
 */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(tx: Tx, entry: AuditEntry) {
    const ctx = RequestContext.get();
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(${AUDIT_LOCK})`;
    const last = await tx.auditLog.findFirst({ orderBy: { seq: 'desc' }, select: { hash: true } });
    const actorId = entry.actorId ?? ctx?.user?.id ?? null;
    const before = json(entry.before);
    const after = json(entry.after);
    const createdAt = new Date();
    const hash = auditHash(last?.hash ?? null, {
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId ?? null,
      actorId,
      before,
      after,
      createdAt,
    });
    await tx.auditLog.create({
      data: {
        action: entry.action,
        entity: entry.entity,
        entityId: entry.entityId ?? null,
        summary: entry.summary,
        before,
        after,
        actorId,
        ip: ctx?.ip ?? null,
        requestId: ctx?.requestId ?? null,
        prevHash: last?.hash ?? null,
        hash,
        createdAt,
      },
    });
  }

  /** Recompute the chain; returns the first broken row id, if any. */
  async verify(): Promise<{ ok: boolean; checked: number; brokenAt?: string }> {
    const rows = await this.prisma.auditLog.findMany({ orderBy: { seq: 'asc' } });
    let prev: string | null = null;
    for (const r of rows) {
      const expected = auditHash(prev, r);
      if (r.prevHash !== prev || r.hash !== expected) return { ok: false, checked: rows.length, brokenAt: r.id };
      prev = r.hash;
    }
    return { ok: true, checked: rows.length };
  }
}
