'use client';

import { Package, Plus } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { ProductSheet } from '@/components/forms/product-sheet';
import { Badge } from '@/components/ui/badge';
import { DataTable } from '@/components/ui/data-table';
import { PageHeader } from '@/components/ui/page-header';
import { SearchInput, Toolbar } from '@/components/ui/toolbar';
import { Select } from '@/components/ui/form';
import { useCategories } from '@/hooks/use-lookups';
import { useList } from '@/hooks/use-list';
import { fmtQty, formatMoney } from '@/lib/format';
import type { Product } from '@/lib/types';
import { useSession } from '@/providers/session';

export default function ProductsPage() {
  return (
    <Suspense>
      <Products />
    </Suspense>
  );
}

function Products() {
  const params = useSearchParams();
  const { can } = useSession();
  const [q, setQ] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [sheet, setSheet] = useState(params.get('new') === '1');
  const categories = useCategories();
  const list = useList<Product>('/products', { q, categoryId: categoryId || undefined });
  const rows = list.data?.pages.flatMap((p) => p.items);

  return (
    <>
      <PageHeader
        eyebrow="Catalog"
        title="Products"
        description="Everything you buy and sell, with live stock across warehouses."
        actions={can('catalog.write') && <button className="btn-primary" onClick={() => setSheet(true)}><Plus className="size-4" /> New product</button>}
      />
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder="Search name, SKU or barcode" />
        <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="sm:w-56" aria-label="Category">
          <option value="">All categories</option>
          {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      </Toolbar>
      <DataTable
        rows={rows}
        loading={list.isLoading}
        rowKey={(r) => r.id}
        href={(r) => `/products/${r.id}`}
        hasMore={list.hasNextPage}
        loadingMore={list.isFetchingNextPage}
        onLoadMore={() => list.fetchNextPage()}
        empty={{ title: 'No products found', hint: 'Try a different search or create a product.' }}
        columns={[
          {
            key: 'name',
            header: 'Product',
            sort: (r) => r.name,
            cell: (r) => (
              <span className="flex items-center gap-3">
                <span className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-ink-700 to-ink-850 ring-1 ring-white/10">
                  <Package className="size-3.5 text-crimson-300" />
                </span>
                <span>
                  <span className="block text-zinc-100">{r.name}</span>
                  <span className="block font-mono text-[11px] text-zinc-500">{r.sku}</span>
                </span>
              </span>
            ),
          },
          { key: 'cat', header: 'Category', cell: (r) => r.category?.name ?? '—', sort: (r) => r.category?.name ?? '' },
          { key: 'vat', header: 'VAT', cell: (r) => <Badge>{r.vatCategory === 'standard' ? '5%' : r.vatCategory === 'zero' ? '0%' : 'Exempt'}</Badge> },
          { key: 'price', header: 'Price', align: 'right', sort: (r) => Number(r.salePrice), cell: (r) => formatMoney(r.salePrice) },
          { key: 'cost', header: 'Cost', align: 'right', cell: (r) => <span className="text-zinc-500">{formatMoney(r.costPrice)}</span> },
          {
            key: 'stock',
            header: 'Available',
            align: 'right',
            sort: (r) => Number(r.available),
            cell: (r) => (
              <span className="inline-flex items-center gap-2">
                {r.low && <Badge tone="warning">Low</Badge>}
                {fmtQty(r.available)} <span className="text-zinc-600">{r.unit?.code}</span>
              </span>
            ),
          },
          { key: 'status', header: 'Status', cell: (r) => <Badge tone={r.isActive ? 'success' : 'neutral'} dot>{r.isActive ? 'Active' : 'Inactive'}</Badge> },
        ]}
        mobile={{
          title: (r) => r.name,
          subtitle: (r) => `${r.sku} · ${fmtQty(r.available)} ${r.unit?.code ?? ''} available`,
          trailing: (r) => formatMoney(r.salePrice),
          badge: (r) => (r.low ? <Badge tone="warning">Low</Badge> : null),
        }}
      />
      <ProductSheet open={sheet} onOpenChange={setSheet} />
    </>
  );
}
