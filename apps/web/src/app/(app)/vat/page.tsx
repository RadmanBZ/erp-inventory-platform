'use client';
import { Landmark } from 'lucide-react';
import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartTooltip } from '@/components/charts/chart-tooltip';
import { AXIS, SERIES } from '@/components/charts/palette';
import { Card, CardHeader } from '@/components/ui/card';
import { Field, Input } from '@/components/ui/form';
import { PageHeader } from '@/components/ui/page-header';
import { Segmented } from '@/components/ui/segmented';
import { useGet } from '@/hooks/use-list';
import { formatCompact, formatMoney } from '@/lib/format';
import { t, tr } from '@/lib/i18n';

interface VatReturn {
  period: { from: string; to: string };
  boxes: Record<'standardRatedSupplies' | 'zeroRatedSupplies' | 'creditNotesIssued' | 'outputVat' | 'purchasesTaxable' | 'inputVat' | 'netVatPayable', string>;
  byMonth: { month: string; output: number; input: number }[];
}

/** Oman files VAT quarterly; quick presets cover the last four quarters. */
function quarters() {
  const now = new Date();
  return Array.from({ length: 4 }, (_, i) => {
    const q = Math.floor(now.getMonth() / 3) - i;
    const y = now.getFullYear() + Math.floor(q / 4);
    const qq = ((q % 4) + 4) % 4;
    const from = new Date(Date.UTC(y, qq * 3, 1));
    const to = new Date(Date.UTC(y, qq * 3 + 3, 0));
    return { value: `${y}-Q${qq + 1}`, label: `Q${qq + 1} ${y}`, from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
  });
}

const BOXES: [keyof VatReturn['boxes'], string, string][] = [
  ['standardRatedSupplies', '1(a)', 'Standard-rated supplies (5%)'],
  ['zeroRatedSupplies', '1(b)', 'Zero-rated supplies'],
  ['creditNotesIssued', '1(c)', 'Credit notes issued (net)'],
  ['outputVat', '1(d)', 'Output VAT due'],
  ['purchasesTaxable', '4(a)', 'Purchases subject to VAT'],
  ['inputVat', '4(b)', 'Recoverable input VAT'],
];

export default function VatPage() {
  const qs = quarters();
  const [preset, setPreset] = useState(qs[1]!.value);
  const [range, setRange] = useState({ from: qs[1]!.from, to: qs[1]!.to });
  const { data, isFetching } = useGet<VatReturn>('/vat-return', range);
  const net = Number(data?.boxes.netVatPayable ?? 0);

  return (
    <>
      <PageHeader eyebrow={t('Finance')} title={t('VAT return')} description={t(
        'Oman VAT at 5%, computed from issued invoices, credit notes and supplier bills for the period.'
      )} />
      <Card className="mb-6 flex flex-col gap-4 p-5 lg:flex-row lg:items-end lg:justify-between">
        <Segmented
          value={preset}
          onChange={(v) => {
            setPreset(v);
            const q = qs.find((x) => x.value === v)!;
            setRange({ from: q.from, to: q.to });
          }}
          options={qs.map((q) => ({ value: q.value, label: q.label }))}
        />
        <div className="grid grid-cols-2 gap-3 sm:w-80">
          <Field label={t('From')}><Input type="date" value={range.from} onChange={(e) => { setPreset(''); setRange((r) => ({ ...r, from: e.target.value })); }} /></Field>
          <Field label={t('To')}><Input type="date" value={range.to} onChange={(e) => { setPreset(''); setRange((r) => ({ ...r, to: e.target.value })); }} /></Field>
        </div>
      </Card>
      <div className="grid gap-4 lg:grid-cols-5">
        <Card className={`surface-hero relative overflow-hidden p-6 lg:col-span-2 ${isFetching ? 'opacity-70' : ''} transition`}>
          <Landmark className="absolute -end-4 -bottom-4 size-32 text-white/[0.04]" />
          <p className="text-xs tracking-wider text-zinc-400 uppercase">{net >= 0 ? t('Net VAT payable') : t('Net VAT refundable')}</p>
          <p className="text-gradient mt-2 text-4xl font-semibold tabular-nums">{data ? formatMoney(Math.abs(net)) : '—'}</p>
          <p className="mt-2 text-sm text-zinc-500">{data ? `${data.period.from} → ${data.period.to}` : ' '}</p>
          <dl className="mt-6 space-y-2 text-sm">
            {BOXES.map(([k, box, label]) => (
              <div key={k} className="flex items-baseline justify-between gap-3 border-t border-white/[0.05] pt-2">
                <dt className="text-zinc-400"><span className="me-2 font-mono text-[11px] text-crimson-300">{box}</span>{tr(label)}</dt>
                <dd className="tabular-nums text-zinc-100">{data ? formatMoney(data.boxes[k]) : '—'}</dd>
              </div>
            ))}
          </dl>
        </Card>
        <Card className="lg:col-span-3">
          <CardHeader title={t('Output vs input VAT')} subtitle={t('By month in the period')} />
          <div className="h-[340px] px-2 pt-4 pb-3">
            <ResponsiveContainer>
              <BarChart data={data?.byMonth ?? []} barGap={2} barCategoryGap="28%">
                <CartesianGrid vertical={false} stroke={AXIS.stroke} />
                <XAxis dataKey="month" tick={AXIS.tick} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v: number) => formatCompact(v)} tick={AXIS.tick} axisLine={false} tickLine={false} width={44} />
                <Tooltip cursor={{ fill: 'rgba(255,255,255,.03)' }} content={(p) => <ChartTooltip {...p} format={(v) => formatMoney(v)} />} />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: '#a1a1aa' }} />
                <Bar dataKey="output" name={t('Output VAT')} fill={SERIES[0]} radius={[4, 4, 0, 0]} />
                <Bar dataKey="input" name={t('Input VAT')} fill={SERIES[1]} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </>
  );
}
