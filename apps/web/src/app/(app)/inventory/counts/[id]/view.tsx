'use client';
import { CheckCheck, Save } from 'lucide-react';
import { use, useMemo, useState } from 'react';
import { StatusBadge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { DetailHeader, DetailSkeleton } from '@/components/ui/detail';
import { ConfirmDialog } from '@/components/ui/sheet';
import { Progress, StatCard, StatGrid } from '@/components/ui/stat';
import { SearchInput } from '@/components/ui/toolbar';
import { useAction } from '@/hooks/use-action';
import { useGet } from '@/hooks/use-list';
import { api, newIdempotencyKey } from '@/lib/api';
import { cn } from '@/lib/cn';
import { fmtDate, fmtQty } from '@/lib/format';
import type { WarehouseRef } from '@/lib/types';
import { useSession } from '@/providers/session';
import { t, tr } from '@/lib/i18n';

interface Count {
  id: string;
  number: string;
  status: string;
  createdAt: string;
  postedAt: string | null;
  note: string | null;
  warehouse?: WarehouseRef;
  lines: { id: string; productId: string; expectedQty: string; countedQty: string | null; variance: string | null; product?: { sku: string; name: string } }[];
}

export default function CountPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { can } = useSession();
  const { data: c, isLoading, refetch } = useGet<Count>(`/counts/${id}`);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [q, setQ] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const post = useAction(() => ({ path: `/counts/${id}/post` }), {
    success: t('Count posted, variances booked'),
    invalidate: ['/counts', '/stock', '/adjustments'],
    onSuccess: () => setConfirm(false),
  });
  const lines = useMemo(
    () => (c?.lines ?? []).filter((l) => !q || `${l.product?.name} ${l.product?.sku}`.toLowerCase().includes(q.toLowerCase())),
    [c, q],
  );
  if (isLoading || !c) return <DetailSkeleton />;
  const open = c.status === 'OPEN' && can('inventory.write');
  const value = (l: Count['lines'][number]) => draft[l.productId] ?? l.countedQty ?? '';
  const counted = c.lines.filter((l) => value(l) !== '').length;
  const variances = c.lines.filter((l) => value(l) !== '' && Number(value(l)) !== Number(l.expectedQty)).length;
  const dirty = Object.keys(draft).length > 0;

  const saveDraft = async () => {
    const entries = Object.entries(draft).filter(([, v]) => v !== '' && !Number.isNaN(Number(v)));
    if (!entries.length) return;
    setSaving(true);
    try {
      await api(`/counts/${id}/lines`, { method: 'PUT', body: { lines: entries.map(([productId, countedQty]) => ({ productId, countedQty })) }, idempotencyKey: newIdempotencyKey() });
      setDraft({});
      await refetch();
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <DetailHeader
        back={{ href: '/inventory/counts', label: t('Stock counts') }}
        eyebrow={t('Stock count')}
        title={c.number}
        badge={<StatusBadge status={tr(c.status)} />}
        meta={<><span>{tr(c.warehouse?.name)}</span><span>{t('Started {fmtDate}', {
            fmtDate: fmtDate(c.createdAt)
          })}</span>{c.postedAt && <span>{t('Posted {fmtDate}', {
            fmtDate: fmtDate(c.postedAt)
          })}</span>}</>}
        actions={
          open && (
            <>
              <button className="btn-ghost" disabled={!dirty || saving} onClick={saveDraft}><Save className="size-4" /> {saving ? t('Saving…') : t('Save counts')}</button>
              <button className="btn-primary" disabled={dirty || counted === 0} onClick={() => setConfirm(true)}><CheckCheck className="size-4" /> {t('Post count')}</button>
            </>
          )
        }
      />
      <StatGrid>
        <StatCard i={0} hero label={t('Progress')} value={`${counted} / ${c.lines.length}`} hint={<Progress value={c.lines.length ? counted / c.lines.length : 0} className="mt-2" />} />
        <StatCard i={1} label={t('Variances')} value={variances} tone={variances ? 'warning' : 'neutral'} hint={t('Lines that differ from the snapshot')} />
        <StatCard i={2} label={t('Unsaved')} value={Object.keys(draft).length} hint={dirty ? t('Save before posting') : t('All saved')} />
        <StatCard i={3} label={t('Warehouse')} value={c.warehouse?.code ?? '—'} hint={tr(c.warehouse?.name)} />
      </StatGrid>
      <div className="mb-4 max-w-sm"><SearchInput value={q} onChange={setQ} placeholder={t('Find product')} /></div>
      <Card className="overflow-hidden">
        <div className="hidden grid-cols-[minmax(0,1fr)_110px_130px_110px] gap-3 border-b border-white/[0.06] px-5 py-3 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase sm:grid">
          <span>{t('Product')}</span><span className="text-end">{t('Expected')}</span><span className="text-end">{t('Counted')}</span><span className="text-end">{t('Variance')}</span>
        </div>
        <ul className="divide-y divide-white/[0.04]">
          {lines.map((l) => {
            const v = value(l);
            const diff = v === '' ? null : Number(v) - Number(l.expectedQty);
            return (
              <li key={l.id} className="grid grid-cols-[minmax(0,1fr)_110px] items-center gap-3 px-5 py-3 sm:grid-cols-[minmax(0,1fr)_110px_130px_110px]">
                <div className="min-w-0">
                  <p className="truncate text-sm text-zinc-100">{l.product?.name}</p>
                  <p className="font-mono text-[11px] text-zinc-500">{l.product?.sku} <span className="sm:hidden">{t('· expected {fmtQty}', {
                      fmtQty: fmtQty(l.expectedQty)
                    })}</span></p>
                </div>
                <span className="hidden text-end text-sm text-zinc-400 tabular-nums sm:block">{fmtQty(l.expectedQty)}</span>
                <input
                  aria-label={t('Counted quantity for {name}', {
                    name: l.product?.name
                  })}
                  className={cn('field text-end', draft[l.productId] !== undefined && 'ring-crimson-500/40')}
                  inputMode="decimal"
                  disabled={!open}
                  value={v}
                  placeholder="—"
                  onChange={(e) => setDraft((d) => ({ ...d, [l.productId]: e.target.value }))}
                />
                <span className={cn('hidden text-end text-sm tabular-nums sm:block', diff === null ? 'text-zinc-600' : diff === 0 ? 'text-success' : diff > 0 ? 'text-info' : 'text-crimson-300')}>
                  {diff === null ? '—' : `${diff > 0 ? '+' : ''}${fmtQty(diff)}`}
                </span>
              </li>
            );
          })}
        </ul>
      </Card>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={t('Post this count?')}
        body={t(
          '{variances} variance line(s) are booked as one adjustment. Uncounted lines are left unchanged. This can\'t be undone.',
          {
            variances
          }
        )}
        confirmLabel={t('Post count')}
        busy={post.isPending}
        onConfirm={() => post.mutate()}
      />
    </>
  );
}
