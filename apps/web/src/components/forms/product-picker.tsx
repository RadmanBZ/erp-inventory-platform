'use client';
import { Check, ChevronsUpDown, Search } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useProductOptions } from '@/hooks/use-lookups';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/format';
import type { Product } from '@/lib/types';
import { t } from '@/lib/i18n';

/** Searchable product combobox with keyboard support (↑ ↓ Enter Esc). */
export function ProductPicker({
  value,
  onChange,
  exclude = [],
  invalid,
}: {
  value: string;
  onChange: (p: Product) => void;
  exclude?: string[];
  invalid?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const { data } = useProductOptions();
  const all = useMemo(() => data?.items ?? [], [data]);
  const selected = all.find((p) => p.id === value);
  const options = useMemo(() => {
    const s = q.toLowerCase();
    return all.filter((p) => !exclude.includes(p.id) || p.id === value).filter((p) => !s || p.name.toLowerCase().includes(s) || p.sku.toLowerCase().includes(s)).slice(0, 40);
  }, [all, q, exclude, value]);

  useEffect(() => {
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const choose = (p: Product) => {
    onChange(p);
    setOpen(false);
    setQ('');
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={cn('field flex items-center justify-between gap-2 text-start', invalid && 'ring-danger/60')}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className={cn('truncate', !selected && 'text-zinc-600')}>{selected ? selected.name : t('Choose a product')}</span>
        <ChevronsUpDown className="size-3.5 shrink-0 text-zinc-500" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            className="surface absolute z-30 mt-1.5 w-full min-w-72 overflow-hidden p-1.5"
          >
            <div className="relative mb-1">
              <Search className="absolute top-1/2 start-2.5 size-3.5 -translate-y-1/2 text-zinc-600" />
              <input
                autoFocus
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setActive(0);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') setActive((a) => Math.min(a + 1, options.length - 1));
                  else if (e.key === 'ArrowUp') setActive((a) => Math.max(a - 1, 0));
                  else if (e.key === 'Enter' && options[active]) {
                    e.preventDefault();
                    choose(options[active]);
                  } else if (e.key === 'Escape') setOpen(false);
                  else return;
                  e.preventDefault();
                }}
                placeholder={t('Search name or SKU')}
                className="h-9 w-full rounded-lg bg-white/[0.04] pe-2 ps-8 text-sm text-white outline-none placeholder:text-zinc-600"
              />
            </div>
            <ul role="listbox" className="max-h-64 overflow-y-auto">
              {options.map((p, i) => (
                <li key={p.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={p.id === value}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => choose(p)}
                    className={cn('flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-start text-sm', i === active ? 'bg-crimson-600/20 text-white' : 'text-zinc-300')}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{p.name}</span>
                      <span className="block font-mono text-[10.5px] text-zinc-500">{t('{sku} · {value} avail.', {
                          sku: p.sku,
                          value: Number(p.available ?? 0).toLocaleString('en-US')
                        })}</span>
                    </span>
                    <span className="text-xs text-zinc-400 tabular-nums">{formatMoney(p.salePrice)}</span>
                    {p.id === value && <Check className="size-3.5 text-crimson-300" />}
                  </button>
                </li>
              ))}
              {!options.length && <li className="px-3 py-6 text-center text-xs text-zinc-500">{t('No products match.')}</li>}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
