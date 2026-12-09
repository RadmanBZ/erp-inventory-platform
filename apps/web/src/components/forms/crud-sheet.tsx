'use client';
import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
import { Controller, useForm, type FieldValues, type Resolver } from 'react-hook-form';
import type { ZodType } from 'zod';
import { Field, Input, Select, Switch, Textarea } from '@/components/ui/form';
import { Sheet } from '@/components/ui/sheet';
import { Spinner } from '@/components/ui/splash';
import { useAction } from '@/hooks/use-action';
import { cn } from '@/lib/cn';
import { t, tr } from '@/lib/i18n';

export interface FieldDef {
  name: string;
  label: string;
  type?: 'text' | 'number' | 'email' | 'select' | 'textarea' | 'switch' | 'password';
  options?: { value: string; label: string }[];
  placeholder?: string;
  hint?: string;
  full?: boolean;
  nullable?: boolean;
}

/**
 * Declarative create/edit sheet for simple master data. The same zod schema that the API
 * validates with drives client-side validation, so both sides agree on every rule.
 */
export function CrudSheet<T extends FieldValues>({
  open,
  onOpenChange,
  title,
  description,
  schema,
  fields,
  defaults,
  initial,
  path,
  id,
  invalidate,
  entity,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string;
  schema: ZodType;
  fields: FieldDef[];
  defaults: T;
  initial?: Partial<T> | null;
  path: string;
  id?: string | null;
  invalidate: string[];
  entity: string;
}) {
  const form = useForm<T>({ resolver: zodResolver(schema as never) as unknown as Resolver<T>, defaultValues: defaults as never });
  useEffect(() => {
    if (open) form.reset({ ...defaults, ...(initial ?? {}) } as T);
  }, [open, initial, defaults, form]);

  const save = useAction((v: T) => ({ path: id ? `${path}/${id}` : path, method: id ? 'PUT' : 'POST', body: v }), {
    success: `${entity} ${id ? 'updated' : 'created'}`,
    invalidate,
    onSuccess: () => onOpenChange(false),
  });
  const errors = form.formState.errors as Record<string, { message?: string }>;

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      description={description}
      footer={
        <>
          <button className="btn-ghost" onClick={() => onOpenChange(false)}>{t('Cancel')}</button>
          <button className="btn-primary" disabled={save.isPending} onClick={form.handleSubmit((v) => save.mutate(v))}>
            {save.isPending ? <Spinner /> : id ? t('Save changes') : t('Create {entity}', {
              entity: entity.toLowerCase()
            })}
          </button>
        </>
      }
    >
      <form className="grid grid-cols-2 gap-4" onSubmit={(e) => e.preventDefault()}>
        {fields.map((f, i) => {
          const reg = form.register(f.name as never, f.nullable ? { setValueAs: (v: string) => (v === '' ? null : v) } : undefined);
          if (f.type === 'switch') {
            return (
              <div key={f.name} className="col-span-2">
                <Controller control={form.control} name={f.name as never} render={({ field }) => <Switch label={tr(f.label)} checked={!!field.value} onChange={field.onChange} />} />
              </div>
            );
          }
          return (
            <Field key={f.name} label={tr(f.label)} hint={tr(f.hint)} error={errors[f.name]} className={cn(f.full || f.type === 'textarea' ? 'col-span-2' : 'col-span-2 sm:col-span-1')}>
              {f.type === 'select' ? (
                <Select {...reg}>
                  {f.options?.map((o) => <option key={o.value} value={o.value}>{tr(o.label)}</option>)}
                </Select>
              ) : f.type === 'textarea' ? (
                <Textarea {...reg} placeholder={tr(f.placeholder)} />
              ) : (
                <Input
                  {...reg}
                  type={f.type === 'number' ? 'text' : (f.type ?? 'text')}
                  inputMode={f.type === 'number' ? 'decimal' : undefined}
                  placeholder={tr(f.placeholder)}
                  autoFocus={i === 0}
                />
              )}
            </Field>
          );
        })}
      </form>
    </Sheet>
  );
}
