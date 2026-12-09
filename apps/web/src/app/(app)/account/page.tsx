'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import { ChangePasswordSchema } from '@rayza/shared';
import { KeyRound, Laptop, LogOut, Smartphone } from 'lucide-react';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { Avatar } from '@/components/layout/sidebar';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/form';
import { PageHeader } from '@/components/ui/page-header';
import { useAction } from '@/hooks/use-action';
import { useGet } from '@/hooks/use-list';
import { ApiError } from '@/lib/api';
import { fmtDateTime, timeAgo } from '@/lib/format';
import { useSession } from '@/providers/session';
import { t, tr } from '@/lib/i18n';

interface Sess { id: string; familyId: string; ip: string | null; userAgent: string | null; createdAt: string; expiresAt: string }

function device(ua: string | null) {
  if (!ua) return { label: t('Unknown device'), mobile: false };
  const mobile = /Mobile|Android|iPhone/i.test(ua);
  const browser = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : '';
  return { label: `${browser}${os ? ` on ${os}` : ''}`, mobile };
}

export default function AccountPage() {
  const { user, logout } = useSession();
  const sessions = useGet<Sess[]>('/auth/sessions');
  const form = useForm<z.input<typeof ChangePasswordSchema>>({ resolver: zodResolver(ChangePasswordSchema) });
  const change = useAction((body: z.input<typeof ChangePasswordSchema>) => ({ path: '/auth/password', body }), {
    success: t('Password changed. Other devices were signed out.'),
    invalidate: ['/auth/sessions'],
    onSuccess: () => form.reset({ currentPassword: '', newPassword: '' }),
  });
  const revoke = useAction((familyId: string) => ({ path: `/auth/sessions/${familyId}`, method: 'DELETE' }), { success: t('Session signed out'), invalidate: ['/auth/sessions'] });
  const err = change.error instanceof ApiError ? change.error.message : null;

  return (
    <>
      <PageHeader eyebrow={t('Account')} title={t('Your account')} />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="surface-hero p-6">
          <Avatar name={user.name} className="size-14 text-lg" />
          <p className="mt-4 text-lg font-semibold text-white">{user.name}</p>
          <p className="text-sm text-zinc-400">{user.email}</p>
          <Badge tone="crimson" className="mt-3">{tr(user.role.name)}</Badge>
          <p className="mt-4 text-xs text-zinc-500">{t('{length} permissions', {
              length: user.permissions.length
            })}</p>
          <button className="btn-ghost mt-6 w-full" onClick={() => logout()}><LogOut className='size-4 rtl:-scale-x-100' /> {t('Sign out')}</button>
        </Card>
        <Card className="p-6">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-zinc-100"><KeyRound className="size-4 text-crimson-300" /> {t('Change password')}</h3>
          <form className="mt-4 space-y-4" onSubmit={form.handleSubmit((v) => change.mutate(v))}>
            <Field label={t('Current password')} error={form.formState.errors.currentPassword}><Input type="password" autoComplete="current-password" {...form.register('currentPassword')} /></Field>
            <Field label={t('New password')} error={form.formState.errors.newPassword} hint={t('12+ characters. Signs out your other devices.')}><Input type="password" autoComplete="new-password" {...form.register('newPassword')} /></Field>
            {err && <p className="text-sm text-danger">{err}</p>}
            <button className="btn-primary w-full" disabled={change.isPending}>{change.isPending ? t('Updating…') : t('Update password')}</button>
          </form>
        </Card>
        <Card className="p-6">
          <h3 className="text-sm font-semibold text-zinc-100">{t('Active sessions')}</h3>
          <p className="mt-1 text-xs text-zinc-500">{t(
            'Refresh tokens rotate on every use; a replayed token signs the whole session out.'
          )}</p>
          <ul className="mt-4 space-y-2">
            {sessions.isLoading && Array.from({ length: 2 }, (_, i) => <li key={i} className="skeleton h-14 rounded-xl" />)}
            {sessions.data?.map((s, i) => {
              const d = device(s.userAgent);
              const Icon = d.mobile ? Smartphone : Laptop;
              return (
                <li key={s.id} className="flex items-center gap-3 rounded-xl bg-white/[0.02] p-3 ring-1 ring-white/[0.05]">
                  <Icon className="size-5 shrink-0 text-zinc-400" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-zinc-100">{tr(d.label)} {i === 0 && <Badge tone="success" className="ms-1">{t('This device')}</Badge>}</p>
                    <p className="text-xs text-zinc-500" title={fmtDateTime(s.createdAt)}>{s.ip ?? t('unknown IP')} · {timeAgo(s.createdAt)}</p>
                  </div>
                  {i > 0 && <button className="btn-ghost h-8 px-2.5 text-xs" disabled={revoke.isPending} onClick={() => revoke.mutate(s.familyId)}>{t('Sign out')}</button>}
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </>
  );
}
