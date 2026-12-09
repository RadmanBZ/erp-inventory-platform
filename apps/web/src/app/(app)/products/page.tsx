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
import { t } from '@/lib/i18n';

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
        eyebrow={t('Catalog')}
        title={t('Products')}
        description={t('Everything you buy and sell, with live stock across warehouses.')}
        actions={can('catalog.write') && <button className="btn-primary" onClick={() => setSheet(true)}><Plus className="size-4" /> {t('New product')}</button>}
      />
      <Toolbar>
        <SearchInput value={q} onChange={setQ} placeholder={t('Search name, SKU or barcode')} />
        <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="sm:w-56" aria-label={t('Category')}>
          <option value="">{t('All categories')}</option>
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
        empty={{ title: t('No products found'), hint: t('Try a different search or create a product.') }}
        columns={[
          {
            key: 'name',
            header: t('Product'),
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
          { key: 'cat', header: t('Category'), cell: (r) => r.category?.name ?? '—', sort: (r) => r.category?.name ?? '' },
          { key: 'vat', header: t('VAT'), cell: (r) => <Badge>{r.vatCategory === 'standard' ? '5%' : r.vatCategory === 'zero' ? '0%' : t('Exempt')}</Badge> },
          { key: 'price', header: t('Price'), align: 'right', sort: (r) => Number(r.salePrice), cell: (r) => formatMoney(r.salePrice) },
          { key: 'cost', header: t('Cost'), align: 'right', cell: (r) => <span className="text-zinc-500">{formatMoney(r.costPrice)}</span> },
          {
            key: 'stock',
            header: t('Available'),
            align: 'right',
            sort: (r) => Number(r.available),
            cell: (r) => (
              <span className="inline-flex items-center gap-2">
                {r.low && <Badge tone="warning">{t('Low')}</Badge>}
                {fmtQty(r.available)} <span className="text-zinc-600">{r.unit?.code}</span>
              </span>
            ),
          },
          { key: 'status', header: t('Status'), cell: (r) => <Badge tone={r.isActive ? 'success' : 'neutral'} dot>{r.isActive ? t('Active') : t('Inactive')}</Badge> },
        ]}
        mobile={{
          title: (r) => r.name,
          subtitle: (r) => t('{sku} · {fmtQty} {code} available', {
            sku: r.sku,
            fmtQty: fmtQty(r.available),
            code: r.unit?.code ?? ''
          }),
          trailing: (r) => formatMoney(r.salePrice),
          badge: (r) => (r.low ? <Badge tone="warning">{t('Low')}</Badge> : null),
        }}
      />
      <ProductSheet open={sheet} onOpenChange={setSheet} />
    </>
  );
}
