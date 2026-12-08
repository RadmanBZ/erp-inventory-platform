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

interface User { id: string; email: string; name: string; isActive: boolean; lastLoginAt: string | null; lockedUntil: string | null; createdAt: string; role: { id: string; name: string } }
interface Role { id: string; name: string }

export default function UsersPage() {
  const { user: me } = useSession();
  const [edit, setEdit] = useState<User | 'new' | null>(null);
  return (
    <>
      <DocList<User>
        eyebrow="Administration"
        title="Users"
        description="People who can sign in. Roles decide what each person can see and do; every change is audited."
        path="/users"
        searchPlaceholder="Search name or email"
        actions={<button className="btn-primary" onClick={() => setEdit('new')}><UserPlus className="size-4" /> Invite user</button>}
        columns={[
          { key: 'n', header: 'User', cell: (r) => <span className="flex items-center gap-3"><Avatar name={r.name} /><span><span className="block">{r.name}{r.id === me.id && <span className="ml-2 text-[11px] text-zinc-500">you</span>}</span><span className="block text-xs font-normal text-zinc-500">{r.email}</span></span></span> },
          { key: 'r', header: 'Role', cell: (r) => <Badge tone={r.role.name === 'Administrator' ? 'crimson' : 'neutral'}>{r.role.name}</Badge> },
          { key: 'l', header: 'Last sign-in', cell: (r) => <span className="text-zinc-400">{r.lastLoginAt ? timeAgo(r.lastLoginAt) : 'Never'}</span> },
          { key: 's', header: 'Status', cell: (r) => (!r.isActive ? <Badge>Disabled</Badge> : r.lockedUntil && new Date(r.lockedUntil) > new Date() ? <Badge tone="warning">Locked</Badge> : <Badge tone="success" dot>Active</Badge>) },
        ]}
        mobile={{ title: (r) => r.name, subtitle: (r) => `${r.email} · ${r.role.name}`, badge: (r) => (r.isActive ? <Badge tone="success">Active</Badge> : <Badge>Disabled</Badge>) }}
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
    { success: isNew ? 'User created' : 'User updated', invalidate: ['/users'], onSuccess: onClose },
  );
  const err = save.error instanceof ApiError ? save.error.message : null;
  return (
    <Sheet
      open={!!value}
      onOpenChange={(o) => !o && onClose()}
      title={isNew ? 'Invite a user' : u?.name}
      description={isNew ? 'They sign in with this email and the temporary password, then change it.' : u?.email}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={save.isPending || !form.name || !form.roleId || (isNew && (!form.email || form.password.length < 12))} onClick={() => save.mutate()}>{save.isPending ? 'Saving…' : 'Save'}</button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Full name"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        {isNew && <Field label="Email"><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>}
        {isNew && <Field label="Temporary password" hint="At least 12 characters"><Input type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>}
        <Field label="Role">
          <Select value={form.roleId} onChange={(e) => setForm({ ...form, roleId: e.target.value })}>
            <option value="">Select…</option>
            {roles.data?.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </Select>
        </Field>
        {u && <Switch checked={form.isActive} onChange={(v) => setForm({ ...form, isActive: v })} label="Can sign in" />}
        {u?.lockedUntil && new Date(u.lockedUntil) > new Date() && (
          <div className="rounded-xl bg-warning/10 p-3 text-sm text-warning ring-1 ring-warning/20">
            Locked after repeated failed sign-ins until {fmtDateTime(u.lockedUntil)}.
            <button
              className="ml-2 underline"
              onClick={async () => {
                await api(`/users/${u.id}`, { method: 'PATCH', body: { isActive: true }, idempotencyKey: newIdempotencyKey() });
                toast.success('Lock cleared');
                qc.invalidateQueries({ queryKey: ['/users'] });
              }}
            >
              Unlock
            </button>
          </div>
        )}
        {err && <p className="text-sm text-danger">{err}</p>}
      </div>
    </Sheet>
  );
}
