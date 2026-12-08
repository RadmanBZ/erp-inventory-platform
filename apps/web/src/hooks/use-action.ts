'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, newIdempotencyKey, type RequestOptions } from '@/lib/api';

/**
 * Mutation wrapper: sends an Idempotency-Key (safe to retry on flaky mobile networks),
 * toasts the outcome and refreshes every cached query under the given prefixes.
 */
export function useAction<TVars = void, TResult = unknown>(
  build: (vars: TVars) => { path: string } & Omit<RequestOptions, 'idempotencyKey'>,
  opts: { success?: string | ((r: TResult) => string); invalidate?: string[]; onSuccess?: (r: TResult, v: TVars) => void } = {},
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (vars: TVars) => {
      const { path, ...rest } = build(vars);
      return api<TResult>(path, { method: 'POST', ...rest, idempotencyKey: newIdempotencyKey() });
    },
    onSuccess: async (r, v) => {
      if (opts.success) toast.success(typeof opts.success === 'function' ? opts.success(r) : opts.success);
      await Promise.all(
        [...(opts.invalidate ?? []), '/dashboard'].map((p) =>
          qc.invalidateQueries({ predicate: (q) => typeof q.queryKey[0] === 'string' && (q.queryKey[0] as string).startsWith(p) }),
        ),
      );
      opts.onSuccess?.(r, v);
    },
  });
}
