import { Global, Injectable, Module } from '@nestjs/common';
import type { Tx } from '../prisma/prisma.service';

export type DocKind = 'PO' | 'GRN' | 'BILL' | 'QT' | 'SO' | 'DN' | 'INV' | 'CN' | 'PAY' | 'TR' | 'ADJ' | 'CNT';

/**
 * Gap-free numbering such as INV-2026-00042. The counter row is locked by the UPDATE and the
 * increment commits or rolls back with the document, so numbers are never skipped or reused.
 */
@Injectable()
export class SequenceService {
  async next(tx: Tx, kind: DocKind, date = new Date()): Promise<string> {
    const year = date.getUTCFullYear();
    const key = `${kind}-${year}`;
    const rows = await tx.$queryRaw<{ n: number }[]>`
      INSERT INTO "DocumentSequence" ("key", "prefix", "next") VALUES (${key}, ${kind}, 2)
      ON CONFLICT ("key") DO UPDATE SET "next" = "DocumentSequence"."next" + 1
      RETURNING "next" - 1 AS n`;
    const n = Number(rows[0]?.n ?? 1);
    return `${kind}-${year}-${String(n).padStart(5, '0')}`;
  }
}

@Global()
@Module({ providers: [SequenceService], exports: [SequenceService] })
export class SequenceModule {}
