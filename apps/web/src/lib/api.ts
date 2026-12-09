/**
 * Thin, typed fetch client.
 * - Same-origin only (`/api` is proxied by Next), cookies carry the session.
 * - Double-submit CSRF token on every mutating request.
 * - A 401 triggers exactly one shared refresh call, then the request is replayed once.
 */
export interface Problem {
  status: number;
  title: string;
  detail?: string;
  code?: string;
  errors?: { path: string; message: string }[];
}

export class ApiError extends Error {
  constructor(public readonly problem: Problem) {
    super(problem.detail ?? problem.title);
  }
  get status() {
    return this.problem.status;
  }
}

import { toast } from 'sonner';
import { t, tr } from './i18n';
import { IS_DEMO, READ_ONLY_MSG, demoApi } from './demo';

const BASE = '/api/v1';
const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function csrfToken(): string {
  if (typeof document === 'undefined') return '';
  const m = document.cookie.match(/(?:^|; )rayza_csrf=([^;]+)/);
  return m?.[1] ? decodeURIComponent(m[1]) : '';
}

let refreshing: Promise<boolean> | null = null;
function refreshSession(): Promise<boolean> {
  refreshing ??= fetch(`${BASE}/auth/refresh`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'x-csrf-token': csrfToken() },
  })
    .then((r) => r.ok)
    .catch(() => false)
    .finally(() => {
      setTimeout(() => (refreshing = null), 0);
    });
  return refreshing;
}

type Query = Record<string, string | number | boolean | undefined | null>;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Query;
  signal?: AbortSignal;
  idempotencyKey?: string;
}

function buildUrl(path: string, query?: Query) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  }
  const s = qs.toString();
  return `${BASE}${path}${s ? `?${s}` : ''}`;
}

export async function api<T>(path: string, opts: RequestOptions = {}, retried = false): Promise<T> {
  const method = opts.method ?? 'GET';
  if (IS_DEMO) {
    const url = buildUrl(path, opts.query).slice(BASE.length);
    const r = await demoApi(method, url, opts.body);
    if (r.detail === READ_ONLY_MSG) toast.info(tr(READ_ONLY_MSG), { id: 'demo-read-only' });
    if (r.status >= 400) throw new ApiError({ status: r.status, title: r.detail ?? 'Request failed', detail: r.detail });
    return r.data as T;
  }
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (MUTATING.has(method)) headers['x-csrf-token'] = csrfToken();
  if (opts.idempotencyKey) headers['Idempotency-Key'] = opts.idempotencyKey;

  const res = await fetch(buildUrl(path, opts.query), {
    method,
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    credentials: 'same-origin',
    signal: opts.signal,
  });

  if (res.status === 401 && !retried && !path.startsWith('/auth/')) {
    if (await refreshSession()) return api<T>(path, opts, true);
  }
  if (!res.ok) {
    let problem: Problem = { status: res.status, title: res.statusText || 'Request failed' };
    try {
      problem = { ...problem, ...((await res.json()) as Partial<Problem>) };
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(problem);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Download a binary (PDF/CSV) through the same auth path. */
export async function download(path: string, filename: string) {
  if (IS_DEMO) {
    toast.info(t('PDF and CSV exports are rendered by the API, so they are not part of the static demo.'));
    return;
  }
  let res = await fetch(buildUrl(path), { credentials: 'same-origin' });
  if (res.status === 401 && (await refreshSession())) {
    res = await fetch(buildUrl(path), { credentials: 'same-origin' });
  }
  if (!res.ok) throw new ApiError({ status: res.status, title: 'Download failed' });
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  a.click();
  URL.revokeObjectURL(url);
}

export const newIdempotencyKey = () => crypto.randomUUID();
