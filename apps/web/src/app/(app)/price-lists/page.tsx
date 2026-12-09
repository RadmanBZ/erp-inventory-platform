'use client';
import { Plus, Star, Tags, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { ProductPicker } from '@/components/forms/product-picker';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Empty } from '@/components/ui/empty';
import { Field, Input, Switch } from '@/components/ui/form';
import { PageHeader } from '@/components/ui/page-header';
import { Sheet } from '@/components/ui/sheet';
import { useAction } from '@/hooks/use-action';
import { useGet } from '@/hooks/use-list';
import { usePriceLists } from '@/hooks/use-lookups';
import { ApiError } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { useSession } from '@/providers/session';
import { t } from '@/lib/i18n';

interface Detail { id: string; name: string; isDefault: boolean; items: { productId: string; price: string; product: { sku: string; name: string; salePrice: string } }[] }
type Item = { productId: string; price: string; name: string; sku: string; base: string };

export default function PriceListsPage() {
  const { can } = useSession();
  const { data, isLoading } = usePriceLists();
  const [open, setOpen] = useState<string | 'new' | null>(null);
  return (
    <>
      <PageHeader
        eyebrow={t('Catalog')}
        title={t('Price lists')}
        description={t(
          'Contract prices per customer group. Quotes and orders pick these up automatically; anything not listed falls back to the product\'s sale price.'
        )}
        actions={can('catalog.write') && <button className="btn-primary" onClick={() => setOpen('new')}><Plus className="size-4" /> {t('New price list')}</button>}
      />
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 3 }, (_, i) => <div key={i} className="skeleton h-36 rounded-2xl" />)}</div>
      ) : !data?.length ? (
        <Empty icon={Tags} title={t('No price lists')} hint={t('Create one for wholesale or key-account pricing.')} />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.map((p, i) => (
            <motion.button key={p.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} onClick={() => setOpen(p.id)} className="text-start">
              <Card className="group relative h-full overflow-hidden p-5 transition hover:ring-crimson-500/30">
                <div className="pointer-events-none absolute -top-10 -end-10 size-32 rounded-full bg-crimson-600/10 blur-2xl transition group-hover:bg-crimson-600/20" />
                <div className="flex items-center justify-between">
                  <Tags className="size-5 text-crimson-300" />
                  {p.isDefault && <Badge tone="crimson"><Star className="size-3" /> {t('Default')}</Badge>}
                </div>
                <p className="mt-4 text-lg font-semibold text-white">{p.name}</p>
                <p className="mt-1 text-sm text-zinc-500">{t('{items} products · {customers} customers', {
                    items: p._count.items,
                    customers: p._count.customers
                  })}</p>
              </Card>
            </motion.button>
          ))}
        </div>
      )}
      <PriceListSheet id={open} onClose={() => setOpen(null)} canEdit={can('catalog.write')} />
    </>
  );
}

function PriceListSheet({ id, onClose, canEdit }: { id: string | 'new' | null; onClose: () => void; canEdit: boolean }) {
  const { data } = useGet<Detail>(id && id !== 'new' ? `/price-lists/${id}` : null);
  const [state, setState] = useState<{ key: string | null; name: string; isDefault: boolean; items: Item[] }>({ key: null, name: '', isDefault: false, items: [] });
  const key = id === 'new' ? 'new' : data?.id ?? null;
  if (key && key !== state.key) {
    setState({
      key,
      name: id === 'new' ? '' : (data?.name ?? ''),
      isDefault: id === 'new' ? false : !!data?.isDefault,
      items: id === 'new' ? [] : (data?.items ?? []).map((i) => ({ productId: i.productId, price: String(Number(i.price)), name: i.product.name, sku: i.product.sku, base: i.product.salePrice })),
    });
  }
  const save = useAction(
    () => ({ path: id === 'new' ? '/price-lists' : `/price-lists/${id}`, method: id === 'new' ? 'POST' : 'PUT', body: { name: state.name, isDefault: state.isDefault, items: state.items.filter((i) => Number(i.price) >= 0 && i.price !== '').map((i) => ({ productId: i.productId, price: i.price })) } }),
    { success: t('Price list saved'), invalidate: ['/price-lists'], onSuccess: () => { setState((s) => ({ ...s, key: null })); onClose(); } },
  );
  const err = save.error instanceof ApiError ? save.error.message : null;
  return (
    <Sheet
      open={!!id}
      onOpenChange={(o) => { if (!o) { setState((s) => ({ ...s, key: null })); onClose(); } }}
      wide
      title={id === 'new' ? t('New price list') : state.name || t('Price list')}
      description={t('Discount is shown against each product\'s standard sale price.')}
      footer={canEdit && <><button className="btn-ghost" onClick={onClose}>{t('Cancel')}</button><button className="btn-primary" disabled={!state.name || save.isPending} onClick={() => save.mutate()}>{save.isPending ? t('Saving…') : t('Save')}</button></>}
    >
      {id !== 'new' && !data ? (
        <div className="space-y-2">{Array.from({ length: 5 }, (_, i) => <div key={i} className="skeleton h-12" />)}</div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
            <Field label={t('Name')}><Input value={state.name} disabled={!canEdit} onChange={(e) => setState({ ...state, name: e.target.value })} /></Field>
            <Switch checked={state.isDefault} onChange={(v) => canEdit && setState({ ...state, isDefault: v })} label={t('Default for new customers')} />
          </div>
          {canEdit && (
            <ProductPicker
              value=""
              exclude={state.items.map((i) => i.productId)}
              onChange={(p) => setState((s) => ({ ...s, items: [{ productId: p.id, price: String(Number(p.salePrice)), name: p.name, sku: p.sku, base: p.salePrice }, ...s.items] }))}
            />
          )}
          <ul className="divide-y divide-white/[0.05] rounded-xl ring-1 ring-white/[0.06]">
            {state.items.length === 0 && <li className="p-4 text-sm text-zinc-500">{t('No products yet. Pick one above.')}</li>}
            {state.items.map((i) => {
              const disc = Number(i.base) ? 1 - Number(i.price) / Number(i.base) : 0;
              return (
                <li key={i.productId} className="flex items-center gap-3 px-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-zinc-100">{i.name}</p>
                    <p className="font-mono text-[11px] text-zinc-500">{t('{sku} · list {formatMoney}', {
                        sku: i.sku,
                        formatMoney: formatMoney(i.base)
                      })}</p>
                  </div>
                  <span className={`w-14 text-end text-xs tabular-nums ${disc > 0 ? 'text-success' : disc < 0 ? 'text-warning' : 'text-zinc-600'}`}>{disc ? `${disc > 0 ? '−' : '+'}${Math.abs(disc * 100).toFixed(1)}%` : '—'}</span>
                  <input aria-label={t('Price for {name}', {
                    name: i.name
                  })} className="field w-28 text-end" inputMode="decimal" disabled={!canEdit} value={i.price} onChange={(e) => setState((s) => ({ ...s, items: s.items.map((x) => (x.productId === i.productId ? { ...x, price: e.target.value } : x)) }))} />
                  {canEdit && <button type="button" className="grid size-8 place-items-center rounded-lg text-zinc-600 hover:bg-danger/10 hover:text-danger" aria-label={t('Remove')} onClick={() => setState((s) => ({ ...s, items: s.items.filter((x) => x.productId !== i.productId) }))}><Trash2 className="size-4" /></button>}
                </li>
              );
            })}
          </ul>
          {err && <p className="text-sm text-danger">{err}</p>}
        </div>
      )}
    </Sheet>
  );
}
