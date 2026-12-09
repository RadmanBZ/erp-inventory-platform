'use client';
import { Card } from '@/components/ui/card';
import { DataTable } from '@/components/ui/data-table';
import { fmtQty, formatMoney } from '@/lib/format';
import type { DocLine } from '@/lib/types';
import { t, tr } from '@/lib/i18n';

/** Read-only priced lines with optional progress columns (delivered, received, invoiced...). */
export function PricedLines<L extends DocLine>({
  lines,
  progress = [],
}: {
  lines: L[];
  progress?: { header: string; value: (l: L) => string }[];
}) {
  return (
    <DataTable
      rows={lines}
      rowKey={(l) => l.id}
      columns={[
        { key: 'p', header: t('Product'), cell: (l) => <span><span className="block">{l.product.name}</span><span className="block font-mono text-[11px] font-normal text-zinc-500">{l.product.sku}</span></span> },
        { key: 'q', header: t('Qty'), align: 'right', cell: (l) => fmtQty(l.quantity) },
        ...progress.map((p) => ({
          key: p.header,
          header: p.header,
          align: 'right' as const,
          cell: (l: L) => {
            const done = Number(p.value(l));
            const full = done >= Number(l.quantity);
            return <span className={full ? 'text-success' : done > 0 ? 'text-warning' : 'text-zinc-500'}>{fmtQty(done)}</span>;
          },
        })),
        { key: 'u', header: t('Unit price'), align: 'right', cell: (l) => formatMoney(l.unitPrice) },
        { key: 'v', header: t('VAT'), align: 'right', cell: (l) => <span className="text-zinc-500">{Number(l.vatRate)}%</span> },
        { key: 'n', header: t('Net'), align: 'right', cell: (l) => <span className="font-medium text-zinc-100">{formatMoney(l.lineNet)}</span> },
      ]}
      mobile={{
        title: (l) => l.product.name,
        subtitle: (l) => `${fmtQty(l.quantity)} × ${formatMoney(l.unitPrice)}${progress.length ? ` · ${progress.map((p) => `${p.header.toLowerCase()} ${fmtQty(p.value(l))}`).join(' · ')}` : ''}`,
        trailing: (l) => formatMoney(l.lineNet),
      }}
    />
  );
}

export function Totals({ subtotal, vat, total, extra = [] }: { subtotal: string; vat: string; total: string; extra?: [string, string, string?][] }) {
  return (
    <Card className="p-5">
      <dl className="space-y-2 text-sm">
        <Row k="Subtotal" v={formatMoney(subtotal)} />
        <Row k="VAT" v={formatMoney(vat)} />
        <div className="h-px bg-white/[0.06]" />
        <div className="flex items-baseline justify-between">
          <dt className="text-zinc-400">{t('Total')}</dt>
          <dd className="text-gradient text-2xl font-semibold tabular-nums">{formatMoney(total)}</dd>
        </div>
        {extra.map(([k, v, cls]) => <Row key={k} k={k} v={v} cls={cls} />)}
      </dl>
    </Card>
  );
}

function Row({ k, v, cls }: { k: string; v: string; cls?: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-zinc-500">{tr(k)}</dt>
      <dd className={cls ?? 'text-zinc-200 tabular-nums'}>{v}</dd>
    </div>
  );
}

/** Small linked list of related documents (receipts, invoices, deliveries...). */
export function Related({ title, items }: { title: string; items: { id: string; href?: string; label: string; meta: React.ReactNode; trailing?: React.ReactNode }[] }) {
  return (
    <Card className="p-5">
      <h3 className="text-sm font-semibold text-zinc-100">{title}</h3>
      {items.length === 0 ? (
        <p className="mt-3 text-sm text-zinc-500">{t('None yet')}</p>
      ) : (
        <ul className="mt-3 divide-y divide-white/[0.05]">
          {items.map((i) => {
            const body = (
              <div className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="font-mono text-xs text-zinc-200">{tr(i.label)}</p>
                  <p className="text-xs text-zinc-500">{i.meta}</p>
                </div>
                {i.trailing && <div className="shrink-0 whitespace-nowrap">{i.trailing}</div>}
              </div>
            );
            return <li key={i.id}>{i.href ? <a href={i.href} className="block rounded-lg transition hover:bg-white/[0.02]">{body}</a> : body}</li>;
          })}
        </ul>
      )}
    </Card>
  );
}
