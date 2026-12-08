'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { CompanySettingsSchema } from '@ledgr/shared';
import { Building2, FileText, Package } from 'lucide-react';
import { useEffect } from 'react';
import { Controller, useForm } from 'react-hook-form';
import type { z } from 'zod';
import { Card } from '@/components/ui/card';
import { Field, Input, Switch, Textarea } from '@/components/ui/form';
import { PageHeader } from '@/components/ui/page-header';
import { useAction } from '@/hooks/use-action';
import { useGet } from '@/hooks/use-list';
import { ApiError } from '@/lib/api';

type Settings = z.input<typeof CompanySettingsSchema>;

export default function SettingsPage() {
  const { data } = useGet<Settings>('/settings');
  const form = useForm<Settings>({ resolver: zodResolver(CompanySettingsSchema) });
  useEffect(() => {
    if (data) form.reset(data);
  }, [data, form]);
  const save = useAction((body: Settings) => ({ path: '/settings', method: 'PUT', body }), { success: 'Settings saved', invalidate: ['/settings'] });
  const e = form.formState.errors;
  const err = save.error instanceof ApiError ? save.error.message : null;
  if (!data) return <div className="space-y-4"><div className="skeleton h-12 w-64" /><div className="skeleton h-72" /></div>;

  return (
    <form onSubmit={form.handleSubmit((v) => save.mutate(v))}>
      <PageHeader
        eyebrow="Administration"
        title="Company settings"
        description="Printed on every tax invoice. Changes apply to new documents only; issued invoices keep the details they were issued with."
        actions={<button className="btn-primary" disabled={save.isPending || !form.formState.isDirty}>{save.isPending ? 'Saving…' : 'Save changes'}</button>}
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-zinc-100"><Building2 className="size-4 text-crimson-300" /> Legal entity</h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Trading name" error={e.name}><Input {...form.register('name')} /></Field>
            <Field label="Legal name" error={e.legalName}><Input {...form.register('legalName')} /></Field>
            <Field label="VAT number (VATIN)" error={e.vatNumber} hint="OM followed by 10 digits"><Input {...form.register('vatNumber')} className="font-mono" /></Field>
            <Field label="Commercial registration" error={e.crNumber}><Input {...form.register('crNumber')} /></Field>
            <Field label="Phone" error={e.phone}><Input {...form.register('phone')} /></Field>
            <Field label="Email" error={e.email}><Input type="email" {...form.register('email')} /></Field>
            <Field label="Address" error={e.address} className="sm:col-span-2"><Textarea rows={2} {...form.register('address')} /></Field>
          </div>
        </Card>
        <div className="space-y-4">
          <Card className="p-5">
            <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-zinc-100"><FileText className="size-4 text-crimson-300" /> Invoicing</h3>
            <div className="space-y-4">
              <Field label="Default payment terms (days)" error={e.defaultPaymentTermsDays}><Input inputMode="numeric" {...form.register('defaultPaymentTermsDays')} /></Field>
              <Field label="Invoice footer" error={e.invoiceFooter}><Textarea rows={3} {...form.register('invoiceFooter')} placeholder="Bank details, thank-you note…" /></Field>
            </div>
          </Card>
          <Card className="p-5">
            <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-zinc-100"><Package className="size-4 text-crimson-300" /> Inventory</h3>
            <Controller control={form.control} name="allowNegativeStock" render={({ field }) => <Switch checked={!!field.value} onChange={field.onChange} label="Allow negative stock" />} />
            <p className="mt-2 text-xs text-zinc-500">Off is recommended: deliveries are refused when stock is short, which keeps average cost honest.</p>
          </Card>
          {err && <p className="text-sm text-danger">{err}</p>}
        </div>
      </div>
    </form>
  );
}
