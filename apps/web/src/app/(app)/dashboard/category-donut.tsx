'use client';
import { useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Sector, Tooltip } from 'recharts';
import { ChartTooltip } from '@/components/charts/chart-tooltip';
import { SERIES } from '@/components/charts/palette';
import { formatCompact } from '@/lib/format';
import { t, tr } from '@/lib/i18n';

/** More than five categories fold into "Other" so colours never repeat. */
function fold(data: { name: string; value: number }[]) {
  const sorted = [...data].sort((a, b) => b.value - a.value);
  if (sorted.length <= 6) return sorted;
  const head = sorted.slice(0, 5);
  const other = sorted.slice(5).reduce((s, d) => s + d.value, 0);
  return [...head, { name: t('Other'), value: other }];
}

export default function CategoryDonut({ data }: { data: { name: string; value: number }[] }) {
  const rows = fold(data);
  const total = rows.reduce((s, r) => s + r.value, 0);
  const [active, setActive] = useState<number | undefined>(undefined);
  const focus = active !== undefined ? rows[active] : undefined;

  return (
    <div className="flex flex-col items-center gap-4 p-5 sm:flex-row xl:flex-col 2xl:flex-row">
      <div className="relative size-[190px] shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={rows}
              dataKey="value"
              nameKey="name"
              innerRadius={62}
              outerRadius={88}
              paddingAngle={2}
              cornerRadius={4}
              stroke="#0c0c0e"
              strokeWidth={2}
              onMouseEnter={(_, i) => setActive(i)}
              onMouseLeave={() => setActive(undefined)}
              activeShape={(props: object) => <Sector {...props} outerRadius={94} />}
              animationDuration={1100}
            >
              {rows.map((r, i) => (
                <Cell key={r.name} fill={SERIES[i]} />
              ))}
            </Pie>
            <Tooltip content={(p) => <ChartTooltip {...p} format={(v) => `OMR ${formatCompact(v)}`} />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="text-[11px] text-zinc-500">{focus ? tr(focus.name) : t('Total')}</p>
            <p className="text-lg font-semibold text-white tabular-nums">{formatCompact(focus?.value ?? total)}</p>
          </div>
        </div>
      </div>
      <ul className="w-full space-y-2">
        {rows.map((r, i) => (
          <li
            key={r.name}
            onMouseEnter={() => setActive(i)}
            onMouseLeave={() => setActive(undefined)}
            className="flex items-center gap-2.5 rounded-lg px-2 py-1 text-xs transition hover:bg-white/[0.04]"
          >
            <span className="size-2.5 rounded-sm" style={{ background: SERIES[i] }} />
            <span className="flex-1 truncate text-zinc-300">{tr(r.name)}</span>
            <span className="font-mono text-zinc-400 tabular-nums">{total ? ((r.value / total) * 100).toFixed(0) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
