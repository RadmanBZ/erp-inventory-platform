'use client';
import { UserPlus } from 'lucide-react';
import { useState } from 'react';
import { Avatar } from '@/components/layout/sidebar';
import { DocList } from '@/components/docs/doc-list';
import { Badge } from '@/components/ui/badge';
import { Field, Input, Select, Switch } from '@/components/ui/form';
import { Sheet } from '@/components/ui/sheet';
import { useAction } from '@/hooks/use-action';
import { useGet } from '@/hooks/use-list';
import { api, ApiError, newIdempotencyKey } from '@/lib/api';
import { fmtDateTime, timeAgo } from '@/lib/format';
import { useSession } from '@/providers/session';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { t, tr } from '@/lib/i18n';

interface User { id: string; email: string; name: string; isActive: boolean; lastLoginAt: string | null; lockedUntil: string | null; createdAt: string; role: { id: string; name: string } }
interface Role { id: string; name: string }

export default function UsersPage() {
  const { user: me } = useSession();
  const [edit, setEdit] = useState<User | 'new' | null>(null);
  return (
    <>
      <DocList<User>
        eyebrow={t('Administration')}
        title={t('Users')}
        description={t(
          'People who can sign in. Roles decide what each person can see and do; every change is audited.'
        )}
        path="/users"
        searchPlaceholder={t('Search name or email')}
        actions={<button className="btn-primary" onClick={() => setEdit('new')}><UserPlus className="size-4" /> {t('Invite user')}</button>}
        columns={[
          { key: 'n', header: t('User'), cell: (r) => <span className="flex items-center gap-3"><Avatar name={r.name} /><span><span className="block">{r.name}{r.id === me.id && <span className="ms-2 text-[11px] text-zinc-500">{t('you')}</span>}</span><span className="block text-xs font-normal text-zinc-500">{r.email}</span></span></span> },
          { key: 'r', header: t('Role'), cell: (r) => <Badge tone={r.role.name === 'Administrator' ? 'crimson' : 'neutral'}>{tr(r.role.name)}</Badge> },
          { key: 'l', header: t('Last sign-in'), cell: (r) => <span className="text-zinc-400">{r.lastLoginAt ? timeAgo(r.lastLoginAt) : t('Never')}</span> },
          { key: 's', header: t('Status'), cell: (r) => (!r.isActive ? <Badge>{t('Disabled')}</Badge> : r.lockedUntil && new Date(r.lockedUntil) > new Date() ? <Badge tone="warning">{t('Locked')}</Badge> : <Badge tone="success" dot>{t('Active')}</Badge>) },
        ]}
        mobile={{ title: (r) => r.name, subtitle: (r) => `${r.email} · ${tr(r.role.name)}`, badge: (r) => (r.isActive ? <Badge tone="success">{t('Active')}</Badge> : <Badge>{t('Disabled')}</Badge>) }}
        onRowClick={(r) => setEdit(r)}
      />
      <UserSheet value={edit} onClose={() => setEdit(null)} />
    </>
  );
}

function UserSheet({ value, onClose }: { value: User | 'new' | null; onClose: () => void }) {
  const qc = useQueryClient();
  const roles = useGet<Role[]>('/roles');
  const isNew = value === 'new';
  const u = value && value !== 'new' ? value : null;
  const [form, setForm] = useState({ name: '', email: '', password: '', roleId: '', isActive: true });
  const [lastKey, setLastKey] = useState<string | null>(null);
  const key = isNew ? 'new' : (u?.id ?? null);
  if (key !== lastKey) {
    setLastKey(key);
    setForm({ name: u?.name ?? '', email: u?.email ?? '', password: '', roleId: u?.role.id ?? '', isActive: u?.isActive ?? true });
  }
  const save = useAction(
    () =>
      isNew
        ? { path: '/users', body: { name: form.name, email: form.email, password: form.password, roleId: form.roleId } }
        : { path: `/users/${u!.id}`, method: 'PATCH' as const, body: { name: form.name, roleId: form.roleId, isActive: form.isActive } },
    { success: isNew ? t('User created') : t('User updated'), invalidate: ['/users'], onSuccess: onClose },
  );
  const err = save.error instanceof ApiError ? save.error.message : null;
  return (
    <Sheet
      open={!!value}
      onOpenChange={(o) => !o && onClose()}
      title={isNew ? t('Invite a user') : u?.name}
      description={isNew ? t('They sign in with this email and the temporary password, then change it.') : u?.email}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>{t('Cancel')}</button>
          <button className="btn-primary" disabled={save.isPending || !form.name || !form.roleId || (isNew && (!form.email || form.password.length < 12))} onClick={() => save.mutate()}>{save.isPending ? t('Saving…') : t('Save')}</button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t('Full name')}><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        {isNew && <Field label={t('Email')}><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>}
        {isNew && <Field label={t('Temporary password')} hint={t('At least 12 characters')}><Input type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>}
        <Field label={t('Role')}>
          <Select value={form.roleId} onChange={(e) => setForm({ ...form, roleId: e.target.value })}>
            <option value="">{t('Select…')}</option>
            {roles.data?.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </Select>
        </Field>
        {u && <Switch checked={form.isActive} onChange={(v) => setForm({ ...form, isActive: v })} label={t('Can sign in')} />}
        {u?.lockedUntil && new Date(u.lockedUntil) > new Date() && (
          <div className="rounded-xl bg-warning/10 p-3 text-sm text-warning ring-1 ring-warning/20">{t('Locked after repeated failed sign-ins until {fmtDateTime}.', {
              fmtDateTime: fmtDateTime(u.lockedUntil)
            })}<button
              className="ms-2 underline"
              onClick={async () => {
                await api(`/users/${u.id}`, { method: 'PATCH', body: { isActive: true }, idempotencyKey: newIdempotencyKey() });
                toast.success(t('Lock cleared'));
                qc.invalidateQueries({ queryKey: ['/users'] });
              }}
            >{t('Unlock')}</button>
          </div>
        )}
        {err && <p className="text-sm text-danger">{err}</p>}
      </div>
    </Sheet>
  );
}
