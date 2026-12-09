'use client';

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { dateLocale, t } from '@/lib/i18n';
import { ChartTooltip } from '@/components/charts/chart-tooltip';
import { AXIS, SERIES } from '@/components/charts/palette';
import { formatCompact } from '@/lib/format';

const fmtDay = (d: string) => new Date(d).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'short' });

export default function RevenueChart({ data }: { data: { date: string; revenue: number; cost: number }[] }) {
  return (
    <div className="px-2 pt-4 pb-3">
      <div className="mb-2 flex gap-4 px-4 text-xs text-zinc-400">
        <Legend color={SERIES[0]!} label={t('Revenue')} />
        <Legend color={SERIES[1]!} label={t('Cost of goods')} />
      </div>
      <div className="h-[240px] sm:h-[330px]">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 8, right: 16, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="rev-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={SERIES[0]} stopOpacity={0.42} />
                <stop offset="0.6" stopColor={SERIES[0]} stopOpacity={0.08} />
                <stop offset="1" stopColor={SERIES[0]} stopOpacity={0} />
              </linearGradient>
              <linearGradient id="cost-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={SERIES[1]} stopOpacity={0.18} />
                <stop offset="1" stopColor={SERIES[1]} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke={AXIS.stroke} />
            <XAxis
              dataKey="date"
              tickFormatter={fmtDay}
              tick={AXIS.tick}
              axisLine={false}
              tickLine={false}
              minTickGap={40}
            />
            <YAxis
              tickFormatter={(v: number) => formatCompact(v)}
              tick={AXIS.tick}
              axisLine={false}
              tickLine={false}
              width={44}
            />
            <Tooltip
              cursor={{ stroke: 'rgba(240,161,174,.35)', strokeDasharray: '3 3' }}
              content={(p) => (
                <ChartTooltip {...p} labelFormat={fmtDay} format={(v) => `OMR ${v.toLocaleString('en-US', { maximumFractionDigits: 0 })}`} />
              )}
            />
            <Area
              type="monotone"
              dataKey="cost"
              name={t('Cost of goods')}
              stroke={SERIES[1]}
              strokeWidth={2}
              fill="url(#cost-fill)"
              animationDuration={1300}
            />
            <Area
              type="monotone"
              dataKey="revenue"
              name={t('Revenue')}
              stroke={SERIES[0]}
              strokeWidth={2}
              fill="url(#rev-fill)"
              activeDot={{ r: 5, stroke: '#0c0c0e', strokeWidth: 2 }}
              animationDuration={1300}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="h-0.5 w-3 rounded-full" style={{ background: color }} />
      {label}
    </span>
  );
}
