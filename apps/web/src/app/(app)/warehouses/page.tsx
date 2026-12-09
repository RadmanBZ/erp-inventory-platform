'use client';
import { WarehouseSchema } from '@rayza/shared';
import { MapPin, Plus, Warehouse } from 'lucide-react';
import { motion } from 'motion/react';
import Link from 'next/link';
import { useState } from 'react';
import { CrudSheet } from '@/components/forms/crud-sheet';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { Progress } from '@/components/ui/stat';
import { useWarehouses } from '@/hooks/use-lookups';
import { fmtQty, formatCompact } from '@/lib/format';
import { useSession } from '@/providers/session';
import { t } from '@/lib/i18n';

type Row = NonNullable<ReturnType<typeof useWarehouses>['data']>[number];
const TINT = ['#d0435e', '#00a888', '#d28e05', '#338ced', '#e76624', '#9887ef'];

export default function WarehousesPage() {
  const { can } = useSession();
  const whs = useWarehouses();
  const [edit, setEdit] = useState<Row | null | undefined>(undefined);
  const total = whs.data?.reduce((s, w) => s + Number(w.value), 0) || 1;

  return (
    <>
      <PageHeader
        eyebrow={t('Inventory')}
        title={t('Warehouses')}
        description={t('Sites, bin locations and the stock value each one holds.')}
        actions={can('warehouses.write') && <button className="btn-primary" onClick={() => setEdit(null)}><Plus className="size-4" /> {t('New warehouse')}</button>}
      />
      <div className="grid gap-4 md:grid-cols-2">
        {whs.isLoading && [0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-56 rounded-2xl" />)}
        {whs.data?.map((w, i) => (
          <motion.div key={w.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06, duration: 0.5 }}>
            <Card className="relative h-full overflow-hidden p-5">
              <div aria-hidden className="absolute -top-16 -end-16 size-48 rounded-full opacity-25 blur-3xl" style={{ background: TINT[i % TINT.length] }} />
              <div className="relative flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <span className="grid size-11 place-items-center rounded-xl ring-1 ring-white/10" style={{ background: `${TINT[i % TINT.length]}22` }}>
                    <Warehouse className="size-5" style={{ color: TINT[i % TINT.length] }} />
                  </span>
                  <div>
                    <p className="font-semibold text-white">{w.name}</p>
                    <p className="flex items-center gap-1 text-xs text-zinc-500"><MapPin className="size-3" /> {w.address ?? '—'}</p>
                  </div>
                </div>
                <Badge tone={w.isActive ? 'success' : 'neutral'}>{w.code}</Badge>
              </div>
              <div className="relative mt-6 grid grid-cols-3 gap-3">
                <Metric label={t('Stock value')} value={`OMR ${formatCompact(w.value)}`} />
                <Metric label={t('SKUs in stock')} value={String(w.skus)} />
                <Metric label={t('Units')} value={fmtQty(Math.round(Number(w.units)))} />
              </div>
              <div className="relative mt-5">
                <div className="mb-1.5 flex justify-between text-xs text-zinc-500">
                  <span>{t('Share of total inventory value')}</span>
                  <span>{((Number(w.value) / total) * 100).toFixed(0)}%</span>
                </div>
                <Progress value={Number(w.value) / total} />
              </div>
              <div className="relative mt-5 flex flex-wrap gap-1.5">
                {w.locations.map((l) => <Badge key={l.id} className="font-mono">{l.code}</Badge>)}
              </div>
              <div className="relative mt-5 flex gap-2">
                <Link href={`/inventory?warehouseId=${w.id}`} className="btn-ghost h-8 text-xs">{t('View stock')}</Link>
                {can('warehouses.write') && <button className="btn-ghost h-8 text-xs" onClick={() => setEdit(w)}>{t('Edit')}</button>}
              </div>
            </Card>
          </motion.div>
        ))}
      </div>
      <CrudSheet
        open={edit !== undefined}
        onOpenChange={(o) => !o && setEdit(undefined)}
        title={edit ? t('Edit {name}', {
          name: edit.name
        }) : t('New warehouse')}
        entity="Warehouse"
        schema={WarehouseSchema}
        path="/warehouses"
        id={edit?.id}
        invalidate={['/warehouses']}
        defaults={{ code: '', name: '', address: '', isActive: true, locations: [] as { code: string; name: string | null }[] }}
        initial={edit ? { code: edit.code, name: edit.name, address: edit.address ?? '', isActive: edit.isActive, locations: edit.locations.map((l) => ({ code: l.code, name: l.name })) } : null}
        fields={[
          { name: 'code', label: t('Code'), placeholder: t('MCT') },
          { name: 'name', label: t('Name') },
          { name: 'address', label: t('Address'), type: 'textarea' },
          { name: 'isActive', label: t('Active'), type: 'switch' },
        ]}
      />
    </>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white/[0.025] p-3 ring-1 ring-white/[0.05]">
      <p className="text-[11px] text-zinc-500">{label}</p>
      <p className="mt-1 text-sm font-semibold text-white tabular-nums">{value}</p>
    </div>
  );
}
