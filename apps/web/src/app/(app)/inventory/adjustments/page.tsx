'use client';
import { Minus, Plus, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { DocList } from '@/components/docs/doc-list';
import { LineEditor, newLine, toPayload, type EditableLine } from '@/components/forms/line-editor';
import { Badge } from '@/components/ui/badge';
import { Field, Select, Textarea } from '@/components/ui/form';
import { Segmented } from '@/components/ui/segmented';
import { Sheet } from '@/components/ui/sheet';
import { useAction } from '@/hooks/use-action';
import { useWarehouses } from '@/hooks/use-lookups';
import { ApiError } from '@/lib/api';
import { fmtDate, fmtQty, formatMoney, humanize } from '@/lib/format';
import type { DocRef, WarehouseRef } from '@/lib/types';
import { useSession } from '@/providers/session';
import { t } from '@/lib/i18n';

interface Adjustment {
  id: string;
  number: string;
  reason: string;
  note: string | null;
  createdAt: string;
  value: string;
  warehouse?: WarehouseRef;
  lines: { id: string; quantity: string; product?: { sku: string; name: string } }[];
}

const REASONS = ['DAMAGE', 'EXPIRY', 'THEFT', 'FOUND', 'CORRECTION', 'OPENING'] as const;
const ADDS: string[] = ['FOUND', 'OPENING'];

export default function AdjustmentsPage() {
  const { can } = useSession();
  const [open, setOpen] = useState(false);
  return (
    <>
      <DocList<Adjustment>
        eyebrow={t('Inventory')}
        title={t('Adjustments')}
        description={t(
          'Write off damage and expiry, or book stock that turned up. Each adjustment posts to the ledger at average cost.'
        )}
        path="/adjustments"
        searchPlaceholder={t('Search adjustment number')}
        actions={can('inventory.write') && <button className="btn-primary" onClick={() => setOpen(true)}><SlidersHorizontal className="size-4" /> {t('New adjustment')}</button>}
        columns={[
          { key: 'n', header: t('Number'), cell: (r) => <span className="font-mono text-xs">{r.number}</span> },
          { key: 'r', header: t('Reason'), cell: (r) => <Badge tone={ADDS.includes(r.reason) ? 'success' : r.reason === 'CORRECTION' ? 'info' : 'crimson'}>{humanize(r.reason)}</Badge> },
          { key: 'w', header: t('Warehouse'), cell: (r) => r.warehouse?.name },
          { key: 'i', header: t('Items'), cell: (r) => <span className="text-zinc-400">{r.lines.slice(0, 2).map((l) => `${l.product?.name} (${Number(l.quantity) > 0 ? '+' : ''}${fmtQty(l.quantity)})`).join(', ')}{r.lines.length > 2 ? ` +${r.lines.length - 2}` : ''}</span> },
          { key: 'd', header: t('Date'), cell: (r) => fmtDate(r.createdAt) },
          { key: 'v', header: t('Value'), align: 'right', cell: (r) => <span className={Number(r.value) < 0 ? 'text-crimson-300' : 'text-success'}>{formatMoney(r.value)}</span> },
        ]}
        mobile={{ title: (r) => r.number, subtitle: (r) => t('{humanize} · {code} · {length} lines', {
          humanize: humanize(r.reason),
          code: r.warehouse?.code,
          length: r.lines.length
        }), trailing: (r) => formatMoney(r.value) }}
      />
      <AdjustmentSheet open={open} onOpenChange={setOpen} />
    </>
  );
}

function AdjustmentSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const whs = useWarehouses();
  const [warehouseId, setWarehouseId] = useState('');
  const [reason, setReason] = useState<string>('DAMAGE');
  const [dir, setDir] = useState<'out' | 'in'>('out');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<EditableLine[]>([newLine()]);
  const save = useAction<unknown, DocRef>((body) => ({ path: '/adjustments', body }), {
    success: (r) => t('Adjustment {number} posted', {
      number: r.number
    }),
    invalidate: ['/adjustments', '/stock'],
    onSuccess: () => {
      onOpenChange(false);
      setLines([newLine()]);
      setNote('');
    },
  });
  const payload = toPayload(lines, false).map((l) => ({ ...l, quantity: dir === 'out' ? `-${l.quantity}` : l.quantity }));
  const err = save.error instanceof ApiError ? save.error.message : null;

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      wide
      title={t('New stock adjustment')}
      description={t('Posted immediately and recorded in the audit trail.')}
      footer={
        <>
          <button className="btn-ghost" onClick={() => onOpenChange(false)}>{t('Cancel')}</button>
          <button className="btn-primary" disabled={!warehouseId || !payload.length || save.isPending} onClick={() => save.mutate({ warehouseId, reason, note: note || null, lines: payload })}>
            {save.isPending ? t('Posting…') : t('Post adjustment')}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('Warehouse')}>
            <Select value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)}>
              <option value="">{t('Select…')}</option>
              {whs.data?.map((w) => <option key={w.id} value={w.id}>{w.code} · {w.name}</option>)}
            </Select>
          </Field>
          <Field label={t('Reason')}>
            <Select
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (e.target.value !== 'CORRECTION') setDir(ADDS.includes(e.target.value) ? 'in' : 'out');
              }}
            >
              {REASONS.map((r) => <option key={r} value={r}>{humanize(r)}</option>)}
            </Select>
          </Field>
        </div>
        <div className="flex items-center gap-3">
          <Segmented value={dir} onChange={setDir} options={[{ value: 'out', label: t('Remove stock') }, { value: 'in', label: t('Add stock') }]} />
          <span className={dir === 'out' ? 'text-crimson-300' : 'text-success'}>{dir === 'out' ? <Minus className="size-4" /> : <Plus className="size-4" />}</span>
        </div>
        <LineEditor lines={lines} onChange={setLines} showPrice={false} showDiscount={false} />
        <Field label={t('Note')}><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('What happened?')} /></Field>
        {err && <p className="text-sm text-danger">{err}</p>}
      </div>
    </Sheet>
  );
}
