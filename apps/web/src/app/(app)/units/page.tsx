'use client';
import { UnitSchema } from '@rayza/shared';
import { Plus, Scale } from 'lucide-react';
import { useState } from 'react';
import { CrudSheet } from '@/components/forms/crud-sheet';
import { Badge } from '@/components/ui/badge';
import { PageHeader } from '@/components/ui/page-header';
import { useUnits } from '@/hooks/use-lookups';
import { useSession } from '@/providers/session';
import { t } from '@/lib/i18n';

type Row = NonNullable<ReturnType<typeof useUnits>['data']>[number];

export default function UnitsPage() {
  const { can } = useSession();
  const units = useUnits();
  const [edit, setEdit] = useState<Row | null | undefined>(undefined);
  return (
    <>
      <PageHeader
        eyebrow={t('Catalog')}
        title={t('Units of measure')}
        description={t('How products are counted, bought and sold.')}
        actions={can('catalog.write') && <button className="btn-primary" onClick={() => setEdit(null)}><Plus className="size-4" /> {t('New unit')}</button>}
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {units.isLoading && Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton h-32 rounded-2xl" />)}
        {units.data?.map((u, i) => (
          <button
            key={u.id}
            onClick={() => can('catalog.write') && setEdit(u)}
            className="surface group p-5 text-start transition hover:-translate-y-0.5"
            style={{ animation: `fadeUp .5s ${i * 0.04}s both` }}
          >
            <Scale className="size-5 text-crimson-300" />
            <p className="mt-4 font-mono text-2xl font-semibold text-white">{u.code}</p>
            <p className="text-sm text-zinc-400">{u.name}</p>
            <Badge className="mt-3">{t('{products} products', {
                products: u._count.products
              })}</Badge>
          </button>
        ))}
      </div>
      <CrudSheet
        open={edit !== undefined}
        onOpenChange={(o) => !o && setEdit(undefined)}
        title={edit ? t('Edit {code}', {
          code: edit.code
        }) : t('New unit')}
        entity="Unit"
        schema={UnitSchema}
        path="/units"
        id={edit?.id}
        invalidate={['/units']}
        defaults={{ code: '', name: '' }}
        initial={edit ? { code: edit.code, name: edit.name } : null}
        fields={[
          { name: 'code', label: t('Code'), placeholder: t('CTN') },
          { name: 'name', label: t('Name'), placeholder: t('Carton') },
        ]}
      />
    </>
  );
}
