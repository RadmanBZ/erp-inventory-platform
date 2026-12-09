'use client';
import { COUNT_STATUS } from '@rayza/shared';
import { ClipboardList } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { DocList } from '@/components/docs/doc-list';
import { StatusBadge } from '@/components/ui/badge';
import { Field, Select, Textarea } from '@/components/ui/form';
import { Sheet } from '@/components/ui/sheet';
import { useAction } from '@/hooks/use-action';
import { useCategories, useWarehouses } from '@/hooks/use-lookups';
import { fmtDate } from '@/lib/format';
import type { DocRef, WarehouseRef } from '@/lib/types';
import { useSession } from '@/providers/session';
import { t, tr } from '@/lib/i18n';

interface Count {
  id: string;
  number: string;
  status: string;
  note: string | null;
  createdAt: string;
  postedAt: string | null;
  warehouse?: WarehouseRef;
  _count: { lines: number };
}

export default function CountsPage() {
  const { can } = useSession();
  const [open, setOpen] = useState(false);
  return (
    <>
      <DocList<Count>
        eyebrow={t('Inventory')}
        title={t('Stock counts')}
        description={t(
          'Cycle counts with a frozen snapshot of expected quantities. Posting books the variance as one adjustment.'
        )}
        path="/counts"
        statuses={COUNT_STATUS}
        searchPlaceholder={t('Search count number')}
        actions={can('inventory.write') && <button className="btn-primary" onClick={() => setOpen(true)}><ClipboardList className="size-4" /> {t('Start count')}</button>}
        href={(r) => `/inventory/counts/${r.id}`}
        columns={[
          { key: 'n', header: t('Number'), cell: (r) => <span className="font-mono text-xs">{r.number}</span> },
          { key: 'w', header: t('Warehouse'), cell: (r) => r.warehouse?.name },
          { key: 'l', header: t('Products'), align: 'right', cell: (r) => r._count.lines },
          { key: 'd', header: t('Started'), cell: (r) => fmtDate(r.createdAt) },
          { key: 'p', header: t('Posted'), cell: (r) => fmtDate(r.postedAt) },
          { key: 's', header: t('Status'), cell: (r) => <StatusBadge status={tr(r.status)} /> },
        ]}
        mobile={{ title: (r) => r.number, subtitle: (r) => t('{name} · {lines} products', {
          name: r.warehouse?.name,
          lines: r._count.lines
        }), badge: (r) => <StatusBadge status={tr(r.status)} /> }}
      />
      <StartCount open={open} onOpenChange={setOpen} />
    </>
  );
}

function StartCount({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const whs = useWarehouses();
  const cats = useCategories();
  const [warehouseId, setWarehouseId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [note, setNote] = useState('');
  const start = useAction<unknown, DocRef>((body) => ({ path: '/counts', body }), {
    success: (r) => t('Count {number} started', {
      number: r.number
    }),
    invalidate: ['/counts'],
    onSuccess: (r) => router.push(`/inventory/counts/${r.id}`),
  });
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={t('Start a stock count')}
      description={t('Expected quantities are frozen now. Count, enter, then post.')}
      footer={
        <>
          <button className="btn-ghost" onClick={() => onOpenChange(false)}>{t('Cancel')}</button>
          <button className="btn-primary" disabled={!warehouseId || start.isPending} onClick={() => start.mutate({ warehouseId, categoryId: categoryId || null, note: note || null })}>
            {start.isPending ? t('Starting…') : t('Start count')}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t('Warehouse')}>
          <Select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
            <option value="">{t('Select…')}</option>
            {whs.data?.map((w) => <option key={w.id} value={w.id}>{w.code} · {w.name}</option>)}
          </Select>
        </Field>
        <Field label={t('Category')} hint={t('Leave empty to count everything in the warehouse')}>
          <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">{t('All categories')}</option>
            {cats.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label={t('Note')}><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </div>
    </Sheet>
  );
}
