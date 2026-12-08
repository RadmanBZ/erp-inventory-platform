import { AsyncLocalStorage } from 'node:async_hooks';
import type { Permission } from '@rayza/shared';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  roleId: string;
  roleName: string;
  permissions: Set<Permission>;
  sessionId: string;
}

export interface RequestStore {
  requestId: string;
  ip: string | null;
  userAgent: string | null;
  user?: AuthUser;
}

const als = new AsyncLocalStorage<RequestStore>();

/** Per-request context (actor, ip, request id) without threading it through every call. */
export const RequestContext = {
  run<T>(store: RequestStore, fn: () => T): T {
    return als.run(store, fn);
  },
  get(): RequestStore | undefined {
    return als.getStore();
  },
  actorId(): string | null {
    return als.getStore()?.user?.id ?? null;
  },
};
