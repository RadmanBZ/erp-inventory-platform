'use client';

import type { Permission } from '@rayza/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo } from 'react';
import { api, ApiError } from '@/lib/api';

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: { id: string; name: string };
  permissions: Permission[];
}

interface SessionValue {
  user: SessionUser;
  can: (p: Permission) => boolean;
  logout: () => Promise<void>;
}

const SessionContext = createContext<SessionValue | null>(null);

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside <SessionProvider>');
  return ctx;
}

export function useMe() {
  return useQuery({
    queryKey: ['me'],
    queryFn: () => api<SessionUser>('/auth/me'),
    retry: (count, err) => !(err instanceof ApiError && err.status === 401) && count < 2,
    staleTime: 5 * 60_000,
  });
}

export function SessionProvider({
  children,
  fallback,
}: {
  children: React.ReactNode;
  fallback: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const me = useMe();

  useEffect(() => {
    if (me.error instanceof ApiError && me.error.status === 401) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [me.error, pathname, router]);

  const logout = useCallback(async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
    qc.clear();
    router.replace('/login');
  }, [qc, router]);

  const value = useMemo<SessionValue | null>(() => {
    if (!me.data) return null;
    const perms = new Set(me.data.permissions);
    return { user: me.data, can: (p) => perms.has(p), logout };
  }, [me.data, logout]);

  if (!value) return <>{fallback}</>;
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}
