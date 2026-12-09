'use client';
import { ChevronDown, ShieldAlert, ShieldCheck } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useState } from 'react';
import { Avatar } from '@/components/layout/sidebar';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Select } from '@/components/ui/form';
import { PageHeader } from '@/components/ui/page-header';
import { SearchInput, Toolbar } from '@/components/ui/toolbar';
import { useAction } from '@/hooks/use-action';
import { useList } from '@/hooks/use-list';
import { cn } from '@/lib/cn';
import { fmtDateTime } from '@/lib/format';
import { t, tr } from '@/lib/i18n';

interface Entry { id: string; seq: string; action: string; entity: string; entityId: string | null; summary: string; before: unknown; after: unknown; ip: string | null; requestId: string | null; hash: string; createdAt: string; actor: { name: string } | null }

const ENTITIES = ['', 'User', 'Role', 'Product', 'PurchaseOrder', 'SalesOrder', 'Invoice', 'Payment', 'Transfer', 'Adjustment', 'StockCount', 'Settings'];

export default function AuditPage() {
  const [q, setQ] = useState('');
  const [entity, setEntity] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const list = useList<Entry>('/audit', { q, entity: entity || undefined });
  const verify = useAction<void, { ok: boolean; checked: number; brokenAt?: string }>(() => ({ path: '/audit/verify', method: 'GET' }));
  const rows = list.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <>
      <PageHeader
        eyebrow={t('Administration')}
        title={t('Audit trail')}
        description={t(
          'Every change, who made it and from where. Rows are hash-chained and the database refuses edits, so tampering is detectable.'
        )}
        actions={<button className="btn-ghost" disabled={verify.isPending} onClick={() => verify.mutate()}><ShieldCheck className="size-4" /> {verify.isPending ? t('Verifying…') : t('Verify chain')}</button>}
      />
      <AnimatePresence>
        {verify.data && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
            <Card className={cn('mb-5 flex items-center gap-3 p-4', verify.data.ok ? 'ring-success/25' : 'ring-danger/30')}>
              {verify.data.ok ? <ShieldCheck className="size-5 text-success" /> : <ShieldAlert className="size-5 text-danger" />}
              <p className="text-sm text-zinc-200">{verify.data.ok ? t('Chain intact: {checked} entries verified.', {
                checked: verify.data.checked.toLocaleString('en-US')
              }) : t('Chain broken at entry {brokenAt}. Investigate immediately.', {
                brokenAt: verify.data.brokenAt
              })}</p>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
      <Toolbar>
        <div className="flex flex-1 flex-col gap-3 sm:flex-row">
          <SearchInput value={q} onChange={setQ} placeholder={t('Search summaries')} />
          <Select value={entity} onChange={(e) => setEntity(e.target.value)} className="sm:w-48" aria-label={t('Entity')}>
            {ENTITIES.map((e) => <option key={e} value={e}>{e ? tr(e) : t('All entities')}</option>)}
          </Select>
        </div>
      </Toolbar>
      <Card className="overflow-hidden">
        <ol className="relative">
          {list.isLoading && Array.from({ length: 8 }, (_, i) => <li key={i} className="border-b border-white/[0.04] p-4"><div className="skeleton h-10" /></li>)}
          {rows.map((r) => (
            <li key={r.id} className="border-b border-white/[0.04] last:border-0">
              <button className="flex w-full items-start gap-3 px-4 py-3.5 text-start transition hover:bg-white/[0.02] sm:px-5" onClick={() => setOpen(open === r.id ? null : r.id)} aria-expanded={open === r.id}>
                <Avatar name={r.actor?.name ?? t('System')} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-zinc-100">{r.summary}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-zinc-500">
                    <span>{r.actor?.name ?? t('System')}</span><span>{fmtDateTime(r.createdAt)}</span>{r.ip && <span className="font-mono">{r.ip}</span>}
                  </p>
                </div>
                <Badge className="hidden font-mono sm:inline-flex">{r.action}</Badge>
                <ChevronDown className={cn('mt-1 size-4 shrink-0 text-zinc-600 transition', open === r.id && 'rotate-180')} />
              </button>
              <AnimatePresence initial={false}>
                {open === r.id && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                    <div className="grid gap-3 px-5 pb-4 sm:grid-cols-2">
                      {(['before', 'after'] as const).map((k) => (
                        <div key={k}>
                          <p className="mb-1 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">{k}</p>
                          <pre className="max-h-56 overflow-auto rounded-lg bg-black/40 p-3 font-mono text-[11px] leading-relaxed text-zinc-300 ring-1 ring-white/[0.05]">{r[k] ? JSON.stringify(r[k], null, 2) : '—'}</pre>
                        </div>
                      ))}
                      <p className="font-mono text-[10px] break-all text-zinc-600 sm:col-span-2">{t('#{seq} · sha256 {hash}', {
                          seq: r.seq,
                          hash: r.hash
                        })}{r.requestId && t(' · req {requestId}', {
                          requestId: r.requestId
                        })}</p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </li>
          ))}
        </ol>
      </Card>
      {list.hasNextPage && (
        <div className="mt-4 flex justify-center"><button className="btn-ghost" disabled={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>{list.isFetchingNextPage ? t('Loading…') : t('Load more')}</button></div>
      )}
    </>
  );
}
