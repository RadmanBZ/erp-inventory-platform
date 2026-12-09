'use client';
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartTooltip } from '@/components/charts/chart-tooltip';
import { AXIS } from '@/components/charts/palette';
import { formatCompact } from '@/lib/format';
import { t } from '@/lib/i18n';

/** One measure, so one hue: crimson deepens as debt gets older (sequential). */
const STEPS = ['#f0a1ae', '#e0657c', '#c93a55', '#ad2540', '#7a1629'];

export default function AgingChart({ data }: { data: { bucket: string; amount: number }[] }) {
  return (
    <div className="h-[250px] px-2 pt-4 pb-3">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }} barCategoryGap="22%">
          <CartesianGrid vertical={false} stroke={AXIS.stroke} />
          <XAxis dataKey="bucket" tick={AXIS.tick} axisLine={false} tickLine={false} />
          <YAxis tickFormatter={(v: number) => formatCompact(v)} tick={AXIS.tick} axisLine={false} tickLine={false} width={40} />
          <Tooltip
            cursor={{ fill: 'rgba(255,255,255,.03)' }}
            content={(p) => <ChartTooltip {...p} format={(v) => `OMR ${v.toLocaleString('en-US', { maximumFractionDigits: 0 })}`} />}
          />
          <Bar dataKey="amount" name={t('Outstanding')} radius={[4, 4, 0, 0]} animationDuration={1000}>
            {data.map((d, i) => (
              <Cell key={d.bucket} fill={STEPS[Math.min(i, STEPS.length - 1)]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
