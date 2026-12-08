'use client';

import { CategorySchema } from '@ledgr/shared';
import { FolderTree, Plus } from 'lucide-react';
import { useState } from 'react';
import { CrudSheet } from '@/components/forms/crud-sheet';
import { Badge } from '@/components/ui/badge';
import { DataTable } from '@/components/ui/data-table';
import { PageHeader } from '@/components/ui/page-header';
import { useCategories } from '@/hooks/use-lookups';
import { useSession } from '@/providers/session';

type Row = NonNullable<ReturnType<typeof useCategories>['data']>[number];

export default function CategoriesPage() {
  const { can } = useSession();
  const cats = useCategories();
  const [edit, setEdit] = useState<Row | null | undefined>(undefined);
  const total = cats.data?.reduce((s, c) => s + c._count.products, 0) ?? 0;

  return (
    <>
      <PageHeader
        eyebrow="Catalog"
        title="Categories"
        description="Group products for reporting, counting and pricing."
        actions={can('catalog.write') && <button className="btn-primary" onClick={() => setEdit(null)}><Plus className="size-4" /> New category</button>}
      />
      <DataTable
        rows={cats.data}
        loading={cats.isLoading}
        rowKey={(r) => r.id}
        onRowClick={can('catalog.write') ? (r) => setEdit(r) : undefined}
        columns={[
          {
            key: 'name',
            header: 'Category',
            sort: (r) => r.name,
            cell: (r) => (
              <span className="flex items-center gap-3 font-medium text-zinc-100">
                <FolderTree className="size-4 text-crimson-300" /> {r.name}
              </span>
            ),
          },
          { key: 'parent', header: 'Parent', cell: (r) => r.parent?.name ?? '—' },
          {
            key: 'share',
            header: 'Share of catalog',
            cell: (r) => (
              <div className="flex w-48 items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/5">
                  <div className="h-full rounded-full bg-gradient-to-r from-crimson-700 to-crimson-400" style={{ width: `${total ? (r._count.products / total) * 100 : 0}%` }} />
                </div>
                <span className="w-9 text-right text-xs text-zinc-500">{total ? Math.round((r._count.products / total) * 100) : 0}%</span>
              </div>
            ),
          },
          { key: 'count', header: 'Products', align: 'right', sort: (r) => r._count.products, cell: (r) => <Badge>{r._count.products}</Badge> },
        ]}
        mobile={{ title: (r) => r.name, subtitle: (r) => r.parent?.name ?? 'Top level', trailing: (r) => `${r._count.products} products` }}
      />
      <CrudSheet
        open={edit !== undefined}
        onOpenChange={(o) => !o && setEdit(undefined)}
        title={edit ? `Edit ${edit.name}` : 'New category'}
        entity="Category"
        schema={CategorySchema}
        path="/categories"
        id={edit?.id}
        invalidate={['/categories']}
        defaults={{ name: '', parentId: null as string | null }}
        initial={edit ? { name: edit.name, parentId: edit.parentId } : null}
        fields={[
          { name: 'name', label: 'Name', full: true },
          { name: 'parentId', label: 'Parent', type: 'select', nullable: true, full: true, options: [{ value: '', label: 'None (top level)' }, ...(cats.data ?? []).filter((c) => c.id !== edit?.id).map((c) => ({ value: c.id, label: c.name }))] },
        ]}
      />
    </>
  );
}
