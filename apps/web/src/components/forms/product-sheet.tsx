'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import { ProductSchema } from '@rayza/shared';
import { useEffect } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import type { z } from 'zod';
import { Field, Input, Select, Switch, Textarea } from '@/components/ui/form';
import { Sheet } from '@/components/ui/sheet';
import { Spinner } from '@/components/ui/splash';
import { useAction } from '@/hooks/use-action';
import { useCategories, useUnits } from '@/hooks/use-lookups';
import type { Product } from '@/lib/types';
import { t } from '@/lib/i18n';

type In = z.input<typeof ProductSchema>;
type Out = z.output<typeof ProductSchema>;

const empty: In = {
  sku: '',
  name: '',
  description: '',
  barcode: '',
  categoryId: null,
  unitId: '',
  costPrice: '0',
  salePrice: '0',
  vatCategory: 'standard',
  reorderPoint: '0',
  reorderQty: '0',
  trackBatches: false,
  isActive: true,
};

export function ProductSheet({ open, onOpenChange, product }: { open: boolean; onOpenChange: (o: boolean) => void; product?: Product | null }) {
  const categories = useCategories();
  const units = useUnits();
  const form = useForm<In, unknown, Out>({ resolver: zodResolver(ProductSchema), defaultValues: empty });
  const { register, handleSubmit, formState, reset, control } = form;

  useEffect(() => {
    if (!open) return;
    reset(
      product
        ? {
            ...product,
            description: product.description ?? '',
            barcode: product.barcode ?? '',
            costPrice: String(Number(product.costPrice)),
            salePrice: String(Number(product.salePrice)),
            reorderPoint: String(Number(product.reorderPoint)),
            reorderQty: String(Number(product.reorderQty)),
          }
        : { ...empty, unitId: units.data?.[0]?.id ?? '' },
    );
  }, [open, product, reset, units.data]);

  const save = useAction((v: Out) => ({ path: product ? `/products/${product.id}` : '/products', method: product ? 'PUT' : 'POST', body: v }), {
    success: product ? t('Product updated') : t('Product created'),
    invalidate: ['/products', '/stock'],
    onSuccess: () => onOpenChange(false),
  });

  const [costIn, priceIn] = useWatch({ control, name: ['costPrice', 'salePrice'] });
  const cost = Number(costIn || 0);
  const price = Number(priceIn || 0);
  const margin = price > 0 ? ((price - cost) / price) * 100 : 0;
  const e = formState.errors;

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={product ? t('Edit {name}', {
        name: product.name
      }) : t('New product')}
      description={t('Prices are in OMR excluding VAT.')}
      footer={
        <>
          <button className="btn-ghost" onClick={() => onOpenChange(false)}>{t('Cancel')}</button>
          <button className="btn-primary" onClick={handleSubmit((v) => save.mutate(v))} disabled={save.isPending}>
            {save.isPending ? <Spinner /> : product ? t('Save changes') : t('Create product')}
          </button>
        </>
      }
    >
      <form className="grid grid-cols-2 gap-4" onSubmit={(ev) => ev.preventDefault()}>
        <Field label={t('SKU')} error={e.sku}><Input {...register('sku')} placeholder={t('BEV-WTR-500')} autoFocus /></Field>
        <Field label={t('Barcode')} error={e.barcode}><Input {...register('barcode')} inputMode="numeric" /></Field>
        <Field label={t('Name')} error={e.name} className="col-span-2"><Input {...register('name')} /></Field>
        <Field label={t('Category')} error={e.categoryId}>
          <Select {...register('categoryId', { setValueAs: (v) => v || null })}>
            <option value="">{t('Uncategorised')}</option>
            {categories.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </Field>
        <Field label={t('Unit')} error={e.unitId}>
          <Select {...register('unitId')}>
            {units.data?.map((u) => <option key={u.id} value={u.id}>{u.code} · {u.name}</option>)}
          </Select>
        </Field>
        <Field label={t('Cost price')} error={e.costPrice}><Input {...register('costPrice')} inputMode="decimal" /></Field>
        <Field label={t('Sale price')} error={e.salePrice} hint={price ? t('Margin {margin}%', {
          margin: margin.toFixed(1)
        }) : undefined}>
          <Input {...register('salePrice')} inputMode="decimal" />
        </Field>
        <Field label={t('VAT')} error={e.vatCategory}>
          <Select {...register('vatCategory')}>
            <option value="standard">{t('Standard rated (5%)')}</option>
            <option value="zero">{t('Zero rated (0%)')}</option>
            <option value="exempt">{t('Exempt')}</option>
          </Select>
        </Field>
        <div />
        <Field label={t('Reorder point')} error={e.reorderPoint}><Input {...register('reorderPoint')} inputMode="decimal" /></Field>
        <Field label={t('Reorder quantity')} error={e.reorderQty}><Input {...register('reorderQty')} inputMode="decimal" /></Field>
        <Field label={t('Description')} error={e.description} className="col-span-2"><Textarea {...register('description')} /></Field>
        <div className="col-span-2 space-y-2">
          <Controller control={control} name="trackBatches" render={({ field }) => <Switch label={t('Track batches and expiry')} checked={!!field.value} onChange={field.onChange} />} />
          <Controller control={control} name="isActive" render={({ field }) => <Switch label={t('Active (can be sold and purchased)')} checked={!!field.value} onChange={field.onChange} />} />
        </div>
      </form>
    </Sheet>
  );
}
