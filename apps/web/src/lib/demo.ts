/**
 * Static live-demo mode (GitHub Pages).
 *
 * `NEXT_PUBLIC_DEMO=1` builds the app as a static export with no backend. Every GET is answered
 * from a snapshot recorded against the real API (`pnpm demo:record`). The assistant replays recorded
 * answers for its suggested questions. Writes are refused with a clear message, so the demo never
 * pretends to persist anything.
 */
export const IS_DEMO = process.env.NEXT_PUBLIC_DEMO === '1';
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
export const READ_ONLY_MSG = 'Live demo is read-only. Run it locally (docker compose up) to post, approve and edit.';

/** FNV-1a, shared with scripts/demo-record.mjs so both sides derive the same file name. */
export function demoHash(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** `GET /path?b=2&a=1` -> `GET /path?a=1&b=2` (empty params dropped), so key order never matters. */
export function demoKey(method: string, url: string, body?: unknown) {
  const [path, qs = ''] = url.split('?');
  if (method === 'POST' && path === '/assistant/ask') return `POST /assistant/ask ${String((body as { question?: string })?.question ?? '').trim().toLowerCase()}`;
  const params = [...new URLSearchParams(qs)].filter(([, v]) => v !== '').sort(([a], [b]) => a.localeCompare(b));
  return `${method} ${path}${params.length ? `?${new URLSearchParams(params).toString()}` : ''}`;
}

let index: Promise<string[]> | null = null;
const loadIndex = () => (index ??= fetch(`${BASE_PATH}/demo-data/index.json`).then((r) => r.json() as Promise<string[]>));

async function file(key: string): Promise<unknown> {
  if (!(await loadIndex()).includes(key)) return undefined;
  const res = await fetch(`${BASE_PATH}/demo-data/${demoHash(key)}.json`);
  return res.ok ? res.json() : undefined;
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Closest recorded variant of a GET whose exact filters were not captured. */
function nearest(keys: string[], key: string) {
  const [path, qs = ''] = key.slice(4).split('?');
  const want = new URLSearchParams(qs);
  let best: { key: string; score: number } | null = null;
  for (const k of keys) {
    if (!k.startsWith('GET ')) continue;
    const [p, q = ''] = k.slice(4).split('?');
    if (p !== path) continue;
    const have = new URLSearchParams(q);
    let score = 0;
    want.forEach((v, n) => { score += have.get(n) === v ? 2 : have.has(n) ? -1 : 0; });
    have.forEach((_, n) => { if (!want.has(n)) score -= 1; });
    if (!best || score > best.score) best = { key: k, score };
  }
  return best?.key;
}

/** Search the unfiltered snapshot client-side when a `q` was typed. */
function filterQ(data: unknown, q: string): unknown {
  const needle = q.toLowerCase();
  const hit = (row: unknown) => JSON.stringify(row).toLowerCase().includes(needle);
  if (Array.isArray(data)) return data.filter(hit);
  if (data && typeof data === 'object') {
    const out: Record<string, unknown> = { ...data };
    for (const [k, v] of Object.entries(data)) if (Array.isArray(v)) out[k] = v.filter(hit);
    if ('nextCursor' in out) out.nextCursor = null;
    return out;
  }
  return data;
}

export async function demoApi(method: string, url: string, body: unknown): Promise<{ status: number; data?: unknown; detail?: string }> {
  await delay(method === 'GET' ? 140 : 600); // keep skeletons and spinners visible, like the real thing
  const path = url.split('?')[0];
  if (path === '/auth/login' || path === '/auth/logout' || path === '/auth/refresh') return { status: 200, data: { ok: true } };
  if (method === 'POST' && path === '/assistant/ask') {
    await delay(700);
    const recorded = await file(demoKey(method, url, body));
    return { status: 200, data: recorded ?? {
      answer: 'This live demo has no LLM behind it, so it replays recorded answers for the suggested questions. ' +
        'Pick one of the suggestions, or run RAYZA locally with LLM_PROVIDER=gemini to ask anything.',
      provider: 'demo', tools: [], visuals: [], ms: 0,
    } };
  }
  if (method !== 'GET') return { status: 403, detail: READ_ONLY_MSG };

  const key = demoKey(method, url);
  const exact = await file(key);
  if (exact !== undefined) return { status: 200, data: exact };

  const qs = new URLSearchParams(url.split('?')[1] ?? '');
  const q = qs.get('q');
  if (q) {
    qs.delete('q');
    const base = await file(demoKey('GET', `${path}?${qs.toString()}`));
    if (base !== undefined) return { status: 200, data: filterQ(base, q) };
  }
  // A later page of a cursor list that was not recorded: end the list instead of repeating page one.
  if (qs.has('cursor')) return { status: 200, data: { items: [], nextCursor: null } };
  const keys = await loadIndex();
  const near = nearest(keys, key);
  console.info(`[demo] ${key} is not in the snapshot; serving ${near ?? 'nothing'}`);
  if (near) return { status: 200, data: await file(near) };
  return { status: 404, detail: 'Not part of the recorded demo snapshot' };
}
