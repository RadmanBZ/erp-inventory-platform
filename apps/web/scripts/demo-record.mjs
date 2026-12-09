#!/usr/bin/env node
/**
 * Records the static live-demo snapshot (public/demo-data) from a running stack.
 *
 *   API seeded (`SEED_DAYS=400 pnpm db:seed`) on :4000, web on :3000 (`pnpm dev`), then:
 *   node scripts/demo-record.mjs [--web http://localhost:3000]
 *
 * Signs in through the real login form, replays the assistant's suggested questions, then visits every
 * page in a real browser, clicks every tab, and opens every record linked from those pages. Each GET is
 * saved under the same normalised key + FNV-1a hash that src/lib/demo.ts uses at read time.
 */
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const WEB = process.argv.includes('--web') ? process.argv[process.argv.indexOf('--web') + 1] : 'http://localhost:3000';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'demo-data');
const PER_ROUTE = 40; // detail pages pre-rendered per record type

const PAGES = ['/dashboard', '/assistant', '/reports', '/products', '/categories', '/units', '/price-lists', '/inventory', '/inventory/movements',
  '/inventory/transfers', '/inventory/transfers/new', '/inventory/adjustments', '/inventory/counts', '/inventory/batches', '/warehouses',
  '/suppliers', '/purchase-orders', '/purchase-orders/new', '/goods-receipts', '/supplier-bills', '/customers', '/quotations', '/quotations/new',
  '/sales-orders', '/sales-orders/new', '/deliveries', '/invoices', '/credit-notes', '/payments', '/receivables', '/payables', '/vat',
  '/admin/users', '/admin/roles', '/admin/audit', '/admin/integrations', '/admin/settings', '/account'];
const DETAIL = ['/customers', '/inventory/counts', '/inventory/transfers', '/invoices', '/products', '/purchase-orders', '/quotations', '/sales-orders'];

function hash(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}
function key(method, url) {
  const [path, qs = ''] = url.split('?');
  const params = [...new URLSearchParams(qs)].filter(([, v]) => v !== '').sort(([a], [b]) => a.localeCompare(b));
  return `${method} ${path}${params.length ? `?${new URLSearchParams(params).toString()}` : ''}`;
}

const store = new Map();
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
ctx.on('response', async (res) => {
  const url = new URL(res.url());
  if (!url.pathname.startsWith('/api/v1/') || res.request().method() !== 'GET' || !res.ok()) return;
  try { store.set(key('GET', url.pathname.slice(7) + url.search), await res.json()); } catch { /* aborted or binary */ }
});
const page = await ctx.newPage();
const settle = () => page.waitForLoadState('networkidle').catch(() => {});

await page.goto(`${WEB}/login`);
await page.fill('input[type=email]', 'admin@rayza.demo');
await page.fill('input[type=password]', 'Rayza-Demo-2026');
await page.click('button[type=submit]');
await page.waitForURL('**/dashboard');
await settle();

// Assistant: record the answer to every suggested question.
const asked = await page.evaluate(async () => {
  const csrf = decodeURIComponent(document.cookie.match(/(?:^|; )rayza_csrf=([^;]+)/)?.[1] ?? '');
  const suggestions = await (await fetch('/api/v1/assistant/suggestions')).json();
  const out = [];
  for (const question of suggestions) {
    const r = await fetch('/api/v1/assistant/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrf }, body: JSON.stringify({ question }) });
    out.push([question, await r.json()]);
  }
  return out;
});
for (const [q, a] of asked) store.set(`POST /assistant/ask ${q.trim().toLowerCase()}`, a);
console.log(`assistant: ${asked.length} answers`);

const found = new Map(DETAIL.map((r) => [r, new Set()]));
async function collectLinks() {
  const hrefs = await page.$$eval('a[href]', (as) => as.map((a) => a.getAttribute('href')));
  for (const h of hrefs) {
    const m = h?.match(/^(\/[a-z-]+(?:\/[a-z-]+)?)\/([A-Za-z0-9_-]{8,})$/);
    if (m && found.has(m[1]) && m[2] !== 'new' && found.get(m[1]).size < PER_ROUTE) found.get(m[1]).add(m[2]);
  }
}

for (const p of PAGES) {
  await page.goto(`${WEB}${p}`);
  await settle();
  await page.waitForTimeout(300);
  await collectLinks();
  const tabs = page.locator('[role=tab]:visible');
  const n = await tabs.count();
  for (let i = 0; i < n; i++) {
    await tabs.nth(i).click().catch(() => {});
    await settle();
    await collectLinks();
  }
  console.log(`${p} (${n} tabs)`);
}

for (const [route, ids] of found) {
  for (const id of ids) {
    await page.goto(`${WEB}${route}/${id}`);
    await settle();
    const tabs = page.locator('[role=tab]:visible');
    for (let i = 0; i < (await tabs.count()); i++) { await tabs.nth(i).click().catch(() => {}); await settle(); }
  }
  console.log(`${route}/[id]: ${ids.size} records`);
}
await browser.close();

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
for (const [k, json] of store) await writeFile(join(OUT, `${hash(k)}.json`), JSON.stringify(json));
await writeFile(join(OUT, 'index.json'), JSON.stringify([...store.keys()].sort()));
await writeFile(join(OUT, 'manifest.json'), JSON.stringify({
  recordedAt: new Date().toISOString().slice(0, 10),
  routes: Object.fromEntries([...found].map(([r, ids]) => [r, [...ids]])),
}));
console.log(`wrote ${store.size} responses to ${OUT}`);
