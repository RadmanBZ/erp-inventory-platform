'use client';


type Fmt = (v: number) => string;
interface TooltipEntry {
  dataKey?: unknown;
  name?: unknown;
  value?: unknown;
  color?: string;
  payload?: { fill?: string };
}

export function ChartTooltip({
  active,
  payload,
  label,
  format = (v) => v.toLocaleString('en-US'),
  labelFormat,
}: {
  active?: boolean;
  payload?: readonly TooltipEntry[];
  label?: string | number;
  format?: Fmt;
  labelFormat?: (l: string) => string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-white/10 bg-ink-850/95 px-3 py-2.5 text-xs shadow-2xl backdrop-blur-xl">
      {label !== undefined && (
        <p className="mb-1.5 font-medium text-zinc-300">{labelFormat ? labelFormat(String(label)) : String(label)}</p>
      )}
      <div className="space-y-1">
        {payload.map((p) => (
          <div key={String(p.dataKey ?? p.name)} className="flex items-center gap-2">
            <span className="size-2 rounded-full" style={{ background: p.color ?? p.payload?.fill }} />
            <span className="text-zinc-500">{String(p.name)}</span>
            <span className="ml-auto pl-4 font-mono text-zinc-100 tabular-nums">{format(Number(p.value))}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
