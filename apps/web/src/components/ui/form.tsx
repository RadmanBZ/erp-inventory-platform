'use client';
import { forwardRef } from 'react';
import type { FieldError } from 'react-hook-form';
import { cn } from '@/lib/cn';
import { tr } from '@/lib/i18n';

export function Field({
  label,
  error,
  hint,
  children,
  className,
}: {
  label: string;
  error?: FieldError | { message?: string };
  hint?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label className="label">{label}</label>
      {children}
      {error?.message ? (
        <p className="mt-1 text-xs text-danger">{tr(error.message)}</p>
      ) : hint ? (
        <p className="mt-1 text-xs text-zinc-600">{hint}</p>
      ) : null}
    </div>
  );
}

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...props },
  ref,
) {
  return <input ref={ref} className={cn('field', className)} {...props} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...props }, ref) {
    return <textarea ref={ref} rows={3} className={cn('field h-auto py-2.5', className)} {...props} />;
  },
);

export const Select = forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className, children, ...props },
  ref,
) {
  return (
    <select
      ref={ref}
      className={cn(
        'field appearance-none bg-[url("data:image/svg+xml,%3Csvg xmlns=%27http://www.w3.org/2000/svg%27 width=%2712%27 height=%2712%27 viewBox=%270 0 24 24%27 fill=%27none%27 stroke=%27%2371717a%27 stroke-width=%272%27%3E%3Cpath d=%27m6 9 6 6 6-6%27/%3E%3C/svg%3E")] bg-[length:14px] bg-[right_12px_center] bg-no-repeat pe-9',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  );
});

export function Switch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl bg-white/[0.02] px-3 py-2.5 ring-1 ring-white/[0.06]">
      <span className="text-sm text-zinc-300">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative h-6 w-10 rounded-full transition-colors',
          checked ? 'bg-gradient-to-r from-crimson-600 to-crimson-400' : 'bg-white/10',
        )}
      >
        <span
          className={cn(
            'absolute top-1 start-1 size-4 rounded-full bg-white shadow transition-transform',
            checked && 'translate-x-4 rtl:-translate-x-4',
          )}
        />
      </button>
    </label>
  );
}
