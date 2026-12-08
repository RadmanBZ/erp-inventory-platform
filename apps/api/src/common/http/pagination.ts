import { ListQuerySchema, type ListQuery } from '@rayza/shared';
import { zod } from './zod';

export const listQuery = () => zod(ListQuerySchema);
export type { ListQuery };

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

/**
 * Keyset pagination over UUIDv7 ids (time ordered), newest first. Fetch one extra row to
 * know whether another page exists without a COUNT(*).
 */
export function cursorArgs(q: ListQuery) {
  return {
    take: q.limit + 1,
    ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
    orderBy: { id: 'desc' as const },
  };
}

export function toPage<T extends { id: string }>(rows: T[], q: ListQuery): Page<T> {
  const hasMore = rows.length > q.limit;
  const items = hasMore ? rows.slice(0, q.limit) : rows;
  return { items, nextCursor: hasMore ? (items.at(-1)?.id ?? null) : null };
}

export const contains = (q?: string) =>
  q ? { contains: q, mode: 'insensitive' as const } : undefined;
