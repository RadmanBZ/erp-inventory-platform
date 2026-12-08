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
        eyebrow="Inventory"
        title="Stock counts"
        description="Cycle counts with a frozen snapshot of expected quantities. Posting books the variance as one adjustment."
        path="/counts"
        statuses={COUNT_STATUS}
        searchPlaceholder="Search count number"
        actions={can('inventory.write') && <button className="btn-primary" onClick={() => setOpen(true)}><ClipboardList className="size-4" /> Start count</button>}
        href={(r) => `/inventory/counts/${r.id}`}
        columns={[
          { key: 'n', header: 'Number', cell: (r) => <span className="font-mono text-xs">{r.number}</span> },
          { key: 'w', header: 'Warehouse', cell: (r) => r.warehouse?.name },
          { key: 'l', header: 'Products', align: 'right', cell: (r) => r._count.lines },
          { key: 'd', header: 'Started', cell: (r) => fmtDate(r.createdAt) },
          { key: 'p', header: 'Posted', cell: (r) => fmtDate(r.postedAt) },
          { key: 's', header: 'Status', cell: (r) => <StatusBadge status={r.status} /> },
        ]}
        mobile={{ title: (r) => r.number, subtitle: (r) => `${r.warehouse?.name} · ${r._count.lines} products`, badge: (r) => <StatusBadge status={r.status} /> }}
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
    success: (r) => `Count ${r.number} started`,
    invalidate: ['/counts'],
    onSuccess: (r) => router.push(`/inventory/counts/${r.id}`),
  });
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Start a stock count"
      description="Expected quantities are frozen now. Count, enter, then post."
      footer={
        <>
          <button className="btn-ghost" onClick={() => onOpenChange(false)}>Cancel</button>
          <button className="btn-primary" disabled={!warehouseId || start.isPending} onClick={() => start.mutate({ warehouseId, categoryId: categoryId || null, note: note || null })}>
            {start.isPending ? 'Starting…' : 'Start count'}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Warehouse">
          <Select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
            <option value="">Select…</option>
            {whs.data?.map((w) => <option key={w.id} value={w.id}>{w.code} · {w.name}</option>)}
          </Select>
        </Field>
        <Field label="Category" hint="Leave empty to count everything in the warehouse">
          <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">All categories</option>
            {cats.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label="Note"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </div>
    </Sheet>
  );
}
