'use client';
import { PERMISSION_GROUPS, PERMISSIONS, type Permission } from '@rayza/shared';
import { Check, Lock, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/form';
import { PageHeader } from '@/components/ui/page-header';
import { ConfirmDialog } from '@/components/ui/sheet';
import { useAction } from '@/hooks/use-action';
import { useGet } from '@/hooks/use-list';
import { ApiError } from '@/lib/api';
import { cn } from '@/lib/cn';
import { t, tr } from '@/lib/i18n';

interface Role { id: string; name: string; description: string | null; permissions: Permission[]; isSystem: boolean; _count: { users: number } }

export default function RolesPage() {
  const { data: roles, isLoading } = useGet<Role[]>('/roles');
  const [selected, setSel] = useState<string | 'new' | null>(null);
  const sel = selected ?? roles?.[0]?.id ?? null;
  const [draft, setDraft] = useState<{ key: string | null; name: string; description: string; permissions: Set<Permission> }>({ key: null, name: '', description: '', permissions: new Set() });
  const [del, setDel] = useState(false);
  const role = roles?.find((r) => r.id === sel);
  const locked = role?.isSystem && role.name === 'Administrator';

  // Reset the editor when the selection (or the saved role) changes; adjusting state during render avoids an extra effect pass.
  const draftKey = sel === 'new' ? 'new' : role ? `${role.id}:${role.permissions.join()}:${role.name}` : null;
  if (draftKey && draftKey !== draft.key) {
    setDraft(
      sel === 'new'
        ? { key: draftKey, name: '', description: '', permissions: new Set(['dashboard.read']) }
        : { key: draftKey, name: role!.name, description: role!.description ?? '', permissions: new Set(role!.permissions) },
    );
  }

  const save = useAction<void, Role>(
    () => ({ path: sel === 'new' ? '/roles' : `/roles/${sel}`, method: sel === 'new' ? 'POST' : 'PUT', body: { name: draft.name, description: draft.description || null, permissions: [...draft.permissions] } }),
    { success: t('Role saved'), invalidate: ['/roles'], onSuccess: (r) => setSel(r.id) },
  );
  const remove = useAction(() => ({ path: `/roles/${sel}`, method: 'DELETE' }), { success: t('Role deleted'), invalidate: ['/roles'], onSuccess: () => { setDel(false); setSel(null); } });
  const toggle = (p: Permission) => setDraft((d) => { const s = new Set(d.permissions); if (s.has(p)) s.delete(p); else s.add(p); return { ...d, permissions: s }; });
  const err = (save.error ?? remove.error) instanceof ApiError ? (save.error ?? remove.error)!.message : null;

  return (
    <>
      <PageHeader eyebrow={t('Administration')} title={t('Roles & permissions')} description={t(
        'Least privilege by default. The API checks permissions on every request, and the menu hides what a role can\'t use.'
      )} actions={<button className="btn-primary" onClick={() => setSel('new')}><Plus className="size-4" /> {t('New role')}</button>} />
      <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
        <div className="flex gap-2 overflow-x-auto pb-2 lg:flex-col lg:overflow-visible lg:pb-0">
          {isLoading && Array.from({ length: 5 }, (_, i) => <div key={i} className="skeleton h-16 min-w-48 rounded-xl" />)}
          {roles?.map((r) => (
            <button key={r.id} onClick={() => setSel(r.id)} className={cn('relative min-w-48 rounded-xl px-4 py-3 text-start transition', sel === r.id ? 'text-white' : 'text-zinc-400 hover:bg-white/[0.03]')}>
              {sel === r.id && <motion.span layoutId="role-pill" className="surface-hero absolute inset-0 rounded-xl ring-1 ring-crimson-500/30" transition={{ type: 'spring', stiffness: 400, damping: 34 }} />}
              <span className="relative flex items-center justify-between gap-2">
                <span className="text-sm font-medium">{r.name}</span>
                {r.isSystem && <Lock className="size-3.5 text-zinc-500" />}
              </span>
              <span className="relative text-xs text-zinc-500">{t('{length} permissions · {users} users', {
                  length: r.permissions.length,
                  users: r._count.users
                })}</span>
            </button>
          ))}
        </div>
        {(role || sel === 'new') && (
          <Card className="p-5 sm:p-6">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('Name')}><Input value={draft.name} disabled={!!role?.isSystem} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></Field>
              <Field label={t('Description')}><Input value={draft.description} disabled={locked} onChange={(e) => setDraft({ ...draft, description: e.target.value })} /></Field>
            </div>
            {locked && <p className="mt-4 flex items-center gap-2 text-sm text-zinc-400"><ShieldCheck className="size-4 text-crimson-300" /> {t('The Administrator role always keeps every permission.')}</p>}
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {PERMISSION_GROUPS.map((g) => (
                <div key={g.label} className="rounded-xl bg-white/[0.015] p-4 ring-1 ring-white/[0.05]">
                  <div className="mb-3 flex items-center justify-between">
                    <h4 className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">{tr(g.label)}</h4>
                    <Badge>{g.permissions.filter((p) => draft.permissions.has(p)).length}/{g.permissions.length}</Badge>
                  </div>
                  <ul className="space-y-1">
                    {g.permissions.map((p) => {
                      const on = draft.permissions.has(p);
                      return (
                        <li key={p}>
                          <button type="button" disabled={locked} onClick={() => toggle(p)} className="flex w-full items-start gap-3 rounded-lg px-2 py-2 text-start transition hover:bg-white/[0.03] disabled:cursor-not-allowed" role="checkbox" aria-checked={on}>
                            <span className={cn('mt-0.5 grid size-4.5 shrink-0 place-items-center rounded-md ring-1 transition', on ? 'bg-crimson-600 ring-crimson-400' : 'ring-white/15')}>{on && <Check className="size-3 text-white" />}</span>
                            <span>
                              <span className="block font-mono text-xs text-zinc-200">{p}</span>
                              <span className="block text-xs text-zinc-500">{PERMISSIONS[p]}</span>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
            {err && <p className="mt-4 text-sm text-danger">{err}</p>}
            {!locked && (
              <div className="mt-6 flex justify-between gap-2">
                {role && !role.isSystem ? <button className="btn-ghost text-danger" onClick={() => setDel(true)}><Trash2 className="size-4" /> {t('Delete')}</button> : <span />}
                <button className="btn-primary" disabled={!draft.name || save.isPending} onClick={() => save.mutate()}>{save.isPending ? t('Saving…') : t('Save role')}</button>
              </div>
            )}
          </Card>
        )}
      </div>
      <ConfirmDialog open={del} onOpenChange={setDel} title={t('Delete {name}?', {
        name: role?.name
      })} body={t('Only roles with no users can be deleted.')} confirmLabel={t('Delete role')} danger busy={remove.isPending} onConfirm={() => remove.mutate()} />
    </>
  );
}
