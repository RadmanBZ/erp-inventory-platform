'use client';
import { ArrowUp, Sparkles, Wrench } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChartTooltip } from '@/components/charts/chart-tooltip';
import { AXIS, SERIES } from '@/components/charts/palette';
import { LogoMark } from '@/components/ui/logo';
import { useGet } from '@/hooks/use-list';
import { api, ApiError } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatCompact } from '@/lib/format';
import { t, tr } from '@/lib/i18n';

type Visual =
  | { kind: 'table'; columns: string[]; rows: (string | number)[][] }
  | { kind: 'bars'; unit: string; data: { label: string; value: number }[] }
  | { kind: 'stat'; label: string; value: string; hint?: string };
interface Answer { answer: string; provider: string; tools: { name: string }[]; visuals: Visual[]; ms: number }
type Msg = { id: string; role: 'user'; text: string } | { id: string; role: 'assistant'; data?: Answer; error?: string };

export default function AssistantPage() {
  const { data: suggestions } = useGet<string[]>('/assistant/suggestions');
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [msgs, busy]);

  async function ask(question: string) {
    const q = question.trim();
    if (q.length < 2 || busy) return;
    setInput('');
    setMsgs((m) => [...m, { id: crypto.randomUUID(), role: 'user', text: q }]);
    setBusy(true);
    try {
      const data = await api<Answer>('/assistant/ask', { method: 'POST', body: { question: q } });
      setMsgs((m) => [...m, { id: crypto.randomUUID(), role: 'assistant', data }]);
    } catch (e) {
      setMsgs((m) => [...m, { id: crypto.randomUUID(), role: 'assistant', error: e instanceof ApiError ? e.message : 'Something went wrong' }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[calc(100dvh-10rem)] max-w-3xl flex-col">
      {msgs.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
          <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 18 }} className="relative">
            <div className="absolute inset-0 animate-pulse rounded-3xl bg-crimson-600/30 blur-2xl" />
            <div className="surface-hero relative grid size-16 place-items-center rounded-2xl ring-1 ring-crimson-500/30"><Sparkles className="size-7 text-crimson-200" /></div>
          </motion.div>
          <h1 className="mt-6 text-2xl font-semibold tracking-tight text-white sm:text-3xl">{t('Ask your')} <span className="text-gradient">{t('ERP')}</span></h1>
          <p className="mt-2 max-w-md text-sm text-zinc-400">{t(
            'Plain-English questions answered from live data. The assistant can only call read-only tools you have permission for, and never writes anything.'
          )}</p>
          <div className="mt-8 grid w-full gap-2 sm:grid-cols-2">
            {(suggestions ?? Array.from({ length: 4 }, () => '')).map((s, i) =>
              s ? (
                <motion.button
                  key={s}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.05 * i }}
                  onClick={() => ask(s)}
                  className="surface rounded-xl px-4 py-3 text-start text-sm text-zinc-300 transition hover:text-white hover:ring-crimson-500/30"
                >
                  {s}
                </motion.button>
              ) : <div key={i} className="skeleton h-12 rounded-xl" />,
            )}
          </div>
        </div>
      ) : (
        <div className="flex-1 space-y-5 py-4">
          <AnimatePresence initial={false}>
            {msgs.map((m) => (
              <motion.div key={m.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className={cn('flex gap-3', m.role === 'user' && 'justify-end')}>
                {m.role === 'user' ? (
                  <p className="max-w-[85%] rounded-2xl rounded-ee-md bg-gradient-to-br from-crimson-600 to-crimson-800 px-4 py-2.5 text-sm text-white shadow-lg shadow-crimson-950/40">{tr(m.text)}</p>
                ) : (
                  <>
                    <span className="mt-1 grid size-8 shrink-0 place-items-center rounded-lg bg-white/[0.04] ring-1 ring-white/10"><LogoMark className="size-4" /></span>
                    <div className="min-w-0 flex-1">
                      {m.error ? (
                        <p className="text-sm text-danger">{m.error}</p>
                      ) : m.data ? (
                        <>
                          <p className="text-sm leading-relaxed whitespace-pre-line text-zinc-200">{m.data.answer}</p>
                          {m.data.visuals.map((v, i) => <VisualView key={i} v={v} />)}
                          <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
                            {m.data.tools.map((tx, i) => <span key={i} className="inline-flex items-center gap-1 rounded-md bg-white/[0.04] px-2 py-0.5 font-mono ring-1 ring-white/[0.06]"><Wrench className="size-3" />{tx.name}</span>)}
                            <span>{t('{provider} · {ms} ms', {
                                provider: m.data.provider,
                                ms: m.data.ms
                              })}</span>
                          </div>
                        </>
                      ) : null}
                    </div>
                  </>
                )}
              </motion.div>
            ))}
          </AnimatePresence>
          {busy && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center gap-3">
              <span className="grid size-8 place-items-center rounded-lg bg-white/[0.04] ring-1 ring-white/10"><LogoMark className="size-4" /></span>
              <span className="flex gap-1">
                {[0, 1, 2].map((i) => <motion.span key={i} className="size-1.5 rounded-full bg-crimson-400" animate={{ opacity: [0.2, 1, 0.2], y: [0, -3, 0] }} transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }} />)}
              </span>
              <span className="text-xs text-zinc-500">{t('Querying your data…')}</span>
            </motion.div>
          )}
          <div ref={end} />
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          ask(input);
        }}
        className="sticky bottom-20 mt-4 lg:bottom-4"
      >
        <div className="surface flex items-center gap-2 rounded-2xl p-2 shadow-2xl shadow-black/50 backdrop-blur-xl focus-within:ring-crimson-500/40">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={500}
            placeholder={t('Ask about revenue, stock, customers…')}
            aria-label={t('Ask a question')}
            className="h-10 flex-1 bg-transparent px-3 text-sm text-white outline-none placeholder:text-zinc-600"
          />
          <button className="btn-primary size-10 p-0" disabled={busy || input.trim().length < 2} aria-label={t('Send')}><ArrowUp className="size-4" /></button>
        </div>
      </form>
    </div>
  );
}

function VisualView({ v }: { v: Visual }) {
  if (v.kind === 'stat')
    return (
      <div className="surface-hero mt-3 rounded-xl p-4 ring-1 ring-crimson-500/20">
        <p className="text-xs text-zinc-400">{tr(v.label)}</p>
        <p className="text-gradient mt-1 text-2xl font-semibold tabular-nums">{v.value}</p>
        {v.hint && <p className="mt-1 text-xs text-zinc-500">{tr(v.hint)}</p>}
      </div>
    );
  if (v.kind === 'bars')
    return (
      <div className="surface mt-3 rounded-xl p-2" style={{ height: Math.max(140, v.data.length * 32 + 24) }}>
        <ResponsiveContainer>
          <BarChart data={v.data} layout="vertical" margin={{ left: 4, right: 20 }} barCategoryGap="24%">
            <XAxis type="number" tickFormatter={(x: number) => formatCompact(x)} tick={AXIS.tick} axisLine={false} tickLine={false} />
            <YAxis type="category" dataKey="label" width={140} tick={{ ...AXIS.tick, fill: '#a1a1aa' }} axisLine={false} tickLine={false} />
            <Tooltip cursor={{ fill: 'rgba(255,255,255,.03)' }} content={(p) => <ChartTooltip {...p} format={(x) => `${tr(v.unit)} ${x.toLocaleString('en-US', { maximumFractionDigits: 3 })}`} />} />
            <Bar dataKey="value" name={tr(v.unit)} fill={SERIES[0]} radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    );
  return (
    <div className="surface mt-3 overflow-x-auto rounded-xl">
      <table className="w-full text-sm">
        <thead><tr>{v.columns.map((c, i) => <th key={c} className={cn('px-4 py-2.5 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase', i ? 'text-end' : 'text-start')}>{c}</th>)}</tr></thead>
        <tbody className="divide-y divide-white/[0.04]">
          {v.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={cn('px-4 py-2', j ? 'text-end tabular-nums text-zinc-300' : 'text-zinc-100', j === 1 && typeof c === 'string' && 'text-start')}>{typeof c === 'number' ? c.toLocaleString('en-US', { maximumFractionDigits: 3 }) : c}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}
