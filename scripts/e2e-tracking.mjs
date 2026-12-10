#!/usr/bin/env node
/**
 * Mocked browser check for the Tracking screens and the fixes around them.
 *
 *   node scripts/e2e-tracking.mjs [--shots <dir>]
 *
 * Needs Playwright (global install is fine) and a Chromium. It starts its own
 * Vite dev server and answers EVERY api call from page.route mocks: no network,
 * no credentials, and any non-GET call is refused and fails the run.
 */

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { mkdirSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const shotsArg = process.argv.indexOf('--shots');
const SHOTS = shotsArg > -1 ? process.argv[shotsArg + 1] : '/tmp/claude-0/s/706443154599/scratchpad/admin-fix';
mkdirSync(SHOTS, { recursive: true });

let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
} catch {
  const g = execSync('npm root -g').toString().trim();
  ({ chromium } = createRequire(`${g}/`)('playwright'));
}

const PORT = 5199;
const BASE = `http://localhost:${PORT}`;
const API = 'https://gcr-api-clean.vercel.app';
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const TOKEN = `${b64({ alg: 'none' })}.${b64({ role: 'admin', email: 'test@example.com', exp: Math.floor(Date.now() / 1000) + 86400 })}.sig`;

const failures = [];
const check = (ok, what) => { if (!ok) failures.push(what); console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); };

/* ---------------------------------------------------------------- data --- */
const iso = (d) => new Date(Date.now() - d * 86400000).toISOString();
const LISTS = {
  'chat-conversations': { path: '/chat', rows: (n) => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, created_at: iso(i), guest: `Guest ${i}`, messages_count: 3 + i, entity_slug: 'zeke-s-restaurant', session_id: `s-${i}` })) },
  'booking-opt-ins': { path: '/booking-opt-ins' },
  waivers: { path: '/waivers' },
  'transportation-requests': { path: '/ride-requests' },
  'tourist-groups': { path: '/groups' },
  'sms-log': { path: '/sms-log' },
  'entity-bookings': { path: '/calendar-bookings' },
  'artist-bookings': { path: '/artist-bookings' },
  'cooperative-contributions': { path: '/coop-contributions' },
  'device-tokens': { path: '/push-devices' },
  bookings: { path: '/bookings' },
  'search-terms': { path: '/search-terms', rows: (n) => Array.from({ length: n }, (_, i) => ({ term: `snapper ${i}`, count: 40 - i, last_seen: iso(i) })) },
};
const genericRow = (name, i) => ({ id: i + 1, created_at: iso(i), name: `${name} ${i}`, email: `p${i}@example.com`, status: 'ok', notes: 'x'.repeat(i % 3 ? 20 : 200), payload: { a: i } });
const TOTAL = 120;
const SUMMARY = ['chat_conversations', 'booking_opt_ins', 'waivers', 'transportation_requests', 'tourist_groups', 'sms_log', 'entity_bookings', 'artist_bookings', 'cooperative_contributions', 'device_tokens']
  .map((t, i) => ({ table: t, total: 100 * (i + 1), last_7d: i % 3 === 0 ? 0 : 5 + i, last_30d: i % 3 === 0 ? 0 : 40 + i, newest_at: i === 9 ? null : iso(i * 6) }));

/* ---------------------------------------------------------------- mocks -- */
const reqLog = [];
let mode = 'deployed'; // deployed | missing | error | empty

function trackingResponse(url) {
  const u = new URL(url);
  const m = u.pathname.match(/\/api\/admin\/tracking\/([^/]+)(?:\/(.+))?$/);
  if (!m) return null;
  if (mode === 'missing') return { status: 404, body: '<!doctype html><title>404</title>', type: 'text/html' };
  if (mode === 'error') return { status: 500, body: { error: 'relation "waivers" does not exist' } };
  const [, name, id] = m;
  if (name === 'summary') return { body: { rows: mode === 'empty' ? [] : SUMMARY } };
  if (name === 'chat-conversations' && id) {
    if (id === 'nope') return { status: 404, body: { error: 'Conversation not found' } };
    return { body: { conversation: { id, guest: 'Guest 0', entity_slug: 'zeke-s-restaurant' }, messages: [
      { role: 'user', content: 'Where can I rent a kayak?', created_at: iso(1) },
      { role: 'assistant', content: 'Try the marina on Pass-a-Grille.', created_at: iso(1) },
    ] } };
  }
  const limit = Number(u.searchParams.get('limit') || 50);
  const offset = Number(u.searchParams.get('offset') || 0);
  const q = u.searchParams.get('q');
  if (mode === 'empty') return { body: { rows: [], total: 0 } };
  const spec = LISTS[name] || {};
  const total = q ? 3 : TOTAL;
  const n = Math.max(0, Math.min(limit, total - offset));
  const rows = spec.rows ? spec.rows(n) : Array.from({ length: n }, (_, i) => genericRow(name, offset + i));
  return { body: { rows, total } };
}

async function installMocks(context, extra = {}) {
  await context.route(`${API}/**`, async (route) => {
    const req = route.request();
    const url = req.url();
    const method = req.method();
    reqLog.push({ method, url });
    if (method !== 'GET') { failures.push(`write attempted: ${method} ${url}`); return route.fulfill({ status: 405, body: '{}' }); }
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    const t = trackingResponse(url);
    if (t) {
      if (t.type) return route.fulfill({ status: t.status, contentType: t.type, body: t.body });
      return json(t.status || 200, t.body);
    }
    for (const [pattern, handler] of Object.entries(extra)) {
      if (new RegExp(pattern).test(new URL(url).pathname)) { const r = handler(url); return json(r.status || 200, r.body); }
    }
    const p = new URL(url).pathname;
    if (p.endsWith('/provider-status')) return json(200, { ok: true });
    return json(200, { rows: [], entities: [], items: [] });
  });
  await context.route(`${BASE}/api/paperclip/**`, async (route) => {
    const p = new URL(route.request().url()).pathname;
    if (route.request().method() !== 'GET') { failures.push(`paperclip write: ${p}`); return route.fulfill({ status: 405, body: '{}' }); }
    return route.fulfill({ status: extra.paperclipStatus || 403, contentType: 'application/json', body: JSON.stringify({ error: extra.paperclipStatus === 401 ? 'Unauthorized' : 'Board access required' }) });
  });
}

/* ---------------------------------------------------------------- run ---- */
const dev = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
const waitUp = async () => {
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(BASE)).ok) return; } catch { /* not yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('vite did not start');
};

const VIEWS = [[390, 844], [820, 1000], [1440, 900]];

async function newPage(browser, [w, h], extra) {
  const context = await browser.newContext({ viewport: { width: w, height: h }, acceptDownloads: true });
  await context.addInitScript((tok) => { localStorage.setItem('cc_admin_token', tok); }, TOKEN);
  await installMocks(context, extra);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(m.text()));
  page.__errors = errors;
  return { page, context };
}

const noSideways = async (page, label) => {
  const { sw, iw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
  check(sw <= iw, `${label}: no horizontal page scroll (${sw} <= ${iw})`);
};
const noTableScroll = async (page, label) => {
  const over = await page.evaluate(() => [...document.querySelectorAll('.ui-table__scroll')].filter((e) => e.scrollWidth > e.clientWidth + 1).length);
  check(over === 0, `${label}: no table scrolls sideways`);
};
const shot = (page, name) => page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: false });

try {
  await waitUp();
  const browser = await chromium.launch();

  /* ---- deployed: every Tracking screen at three widths ------------------ */
  mode = 'deployed';
  for (const view of VIEWS) {
    const { page, context } = await newPage(browser, view);
    const w = view[0];
    for (const [api, spec] of Object.entries(LISTS)) {
      const label = `${api}@${w}`;
      await page.goto(`${BASE}/tracking${spec.path}`);
      await page.waitForSelector('table.ui-table', { timeout: 8000 }).catch(() => {});
      const rows = await page.locator('table.ui-table tbody tr').count();
      check(rows > 0, `${label}: shows rows (${rows})`);
      await noSideways(page, label);
      await noTableScroll(page, label);
      if (w === 390 || api === 'sms-log' || api === 'chat-conversations') await shot(page, `${api}-${w}`);
    }
    // Health
    await page.goto(`${BASE}/tracking/health`);
    await page.waitForSelector('.trk-tile');
    const tiles = await page.locator('.trk-tile').count();
    const silent = await page.locator('.trk-tile[data-silent="true"] .trk-silent').count();
    check(tiles === SUMMARY.length, `health@${w}: one tile per source (${tiles})`);
    check(silent === SUMMARY.filter((s) => s.last_7d === 0).length && silent > 0, `health@${w}: red silent badge on quiet sources (${silent})`);
    await noSideways(page, `health@${w}`);
    await shot(page, `health-${w}`);
    check(page.__errors.length === 0, `deployed@${w}: no console errors ${page.__errors.slice(0, 2).join(' | ')}`);
    await context.close();
  }

  /* ---- interactions at desktop width ------------------------------------ */
  {
    const { page, context } = await newPage(browser, [1440, 900]);
    await page.goto(`${BASE}/tracking/waivers`);
    await page.waitForSelector('table.ui-table');
    // search
    reqLog.length = 0;
    await page.fill('.ui-table__toolbar input[type="search"]', 'smith');
    await page.waitForTimeout(700);
    check(reqLog.some((r) => /tracking\/waivers\?/.test(r.url) && /[?&]q=smith/.test(r.url)), 'search sends q=');
    await page.fill('.ui-table__toolbar input[type="search"]', '');
    await page.waitForTimeout(700);
    // dates
    reqLog.length = 0;
    await page.fill('input[aria-label="From date"]', '2026-11-01');
    await page.fill('input[aria-label="To date"]', '2026-11-30');
    await page.waitForTimeout(500);
    check(reqLog.some((r) => /from=2026-11-01/.test(r.url) && /to=2026-11-30/.test(r.url)), 'date range sends from= and to=');
    await page.click('text=Clear dates');
    // pagination
    reqLog.length = 0;
    await page.click('button:has-text("Next")');
    await page.waitForTimeout(400);
    check(reqLog.some((r) => /offset=50/.test(r.url) && /limit=50/.test(r.url)), 'Next sends offset=50&limit=50');
    check(await page.locator('text=/51.100 of 120/').count() > 0, 'pager shows 51–100 of 120');
    // CSV export
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }), page.click('button:has-text("Export CSV")')]);
    check(/^waivers-\d{4}-\d{2}-\d{2}\.csv$/.test(dl.suggestedFilename()), `CSV download named ${dl.suggestedFilename()}`);
    const fs = await import('node:fs');
    const csv = fs.readFileSync(await dl.path(), 'utf8');
    check(csv.split('\r\n').filter(Boolean).length === TOTAL + 1, `CSV has header + ${TOTAL} rows (all pages)`);
    // row details drawer
    await page.click('table.ui-table tbody tr:first-child');
    check(await page.locator('.trk-drawer').count() === 1, 'row click opens the details drawer');
    await shot(page, 'row-drawer-1440');
    await page.keyboard.press('Escape');
    // chat transcript
    await page.goto(`${BASE}/tracking/chat`);
    await page.waitForSelector('table.ui-table');
    await page.click('table.ui-table tbody tr:first-child');
    await page.waitForSelector('.trk-chat__msg');
    check(await page.locator('.trk-chat__msg').count() === 2, 'chat drawer shows the transcript');
    await shot(page, 'chat-transcript-1440');
    check(page.__errors.length === 0, `interactions: no console errors ${page.__errors.join(' | ')}`);
    await context.close();
  }

  /* ---- phone drawer ------------------------------------------------------ */
  {
    const { page, context } = await newPage(browser, [390, 844]);
    await page.goto(`${BASE}/tracking/chat`);
    await page.waitForSelector('table.ui-table');
    await page.click('table.ui-table tbody tr:first-child');
    await page.waitForSelector('.trk-chat__msg');
    await noSideways(page, 'chat drawer@390');
    await shot(page, 'chat-transcript-390');
    await context.close();
  }

  /* ---- not deployed / error / empty ------------------------------------- */
  for (const m of ['missing', 'error', 'empty']) {
    mode = m;
    const { page, context } = await newPage(browser, [820, 900]);
    for (const p of ['/tracking/health', '/tracking/waivers', '/tracking/chat', '/tracking/search-terms', '/tracking/bookings']) {
      await page.goto(`${BASE}${p}`);
      await page.waitForTimeout(900);
      const text = await page.locator('main').innerText();
      if (m === 'missing') check(/Not deployed yet/.test(text) && !/Something went wrong/.test(text), `${m} ${p}: "Not deployed yet" state`);
      if (m === 'error') check(/Something went wrong/.test(text) && /Try again/.test(text), `${m} ${p}: error state with retry`);
      if (m === 'empty') check(/No .* (yet|recorded)|No sources|No searches/i.test(text), `${m} ${p}: empty state`);
    }
    await page.goto(`${BASE}/tracking/waivers`);
    await page.waitForTimeout(700);
    await shot(page, `waivers-${m}`);
    await page.goto(`${BASE}/tracking/health`);
    await page.waitForTimeout(700);
    await shot(page, `health-${m}`);
    check(page.__errors.length === 0, `${m}: no uncaught errors ${page.__errors.join(' | ')}`);
    await context.close();
  }
  mode = 'deployed';

  /* ---- Visitor behaviour hint ------------------------------------------- */
  for (const m of ['missing', 'empty']) {
    mode = m;
    const { page, context } = await newPage(browser, [1440, 900], {
      '/api/admin/analytics/platform': () => ({ body: { window_days: 30, totals: {}, traffic: { events: 0, sessions: 0, visitors: 0, search_terms: [], searches_without_results: [] } } }),
    });
    await page.goto(`${BASE}/engagement/behaviour`);
    await page.waitForSelector('text=No searches recorded', { timeout: 8000 }).catch(() => {});
    const t = await page.locator('main').innerText();
    check(/No searches recorded/.test(t) && (m === 'missing' ? /not deployed yet/.test(t) : /deployed but has recorded nothing/.test(t)), `behaviour (${m}): search capture hint`);
    check(await page.locator('a[href="/tracking/search-terms"]').count() >= 1, `behaviour (${m}): links to Search terms`);
    if (m === 'missing') await shot(page, 'behaviour-search-hint');
    await context.close();
  }
  mode = 'deployed';

  /* ---- NEXT GENT, bad ids, photos, listing, page modules, bookings ------ */
  for (const status of [403, 401]) {
    const { page, context } = await newPage(browser, [1440, 900], { paperclipStatus: status });
    for (const p of ['/nextgent', '/nextgent/menu', '/nextgent/businesses', '/nextgent/users']) {
      await page.goto(`${BASE}${p}`);
      await page.waitForSelector('[data-testid="paperclip-gate"]', { timeout: 8000 }).catch(() => {});
      const t = await page.locator('main').innerText();
      check(/Paperclip is not connected or you are not signed in to it/.test(t) && /Paperclip sign-in/.test(t) && /Try again/.test(t) && !/Something went wrong/.test(t), `nextgent ${p} (${status}): clear Paperclip state`);
      if (p === '/nextgent' && status === 403) {
        await page.click('button:has-text("Paperclip sign-in")');
        check(await page.locator('input[type="password"]').count() === 1, 'Paperclip sign-in form opens');
        await shot(page, 'nextgent-paperclip-403');
      }
    }
    await context.close();
  }
  {
    const bad = () => ({ status: 500, body: { error: 'invalid input syntax for type uuid: "not-a-uuid"' } });
    const { page, context } = await newPage(browser, [1440, 900], { '/api/admin/automations/not-a-uuid': bad, '/api/admin/store/items/not-a-uuid': bad });
    for (const [p, back] of [['/automations/build/not-a-uuid', '/automations'], ['/store/items/not-a-uuid', '/store']]) {
      await page.goto(`${BASE}${p}`);
      await page.waitForTimeout(1200);
      const t = await page.locator('main').innerText();
      check(/was not found/.test(t) && !/Something went wrong/.test(t) && await page.locator(`main a[href="${back}"]`).count() >= 1, `${p}: not found with back link`);
      await shot(page, p.includes('store') ? 'store-item-not-found' : 'automation-not-found');
    }
    await context.close();
  }
  {
    const places = 'https://maps.googleapis.com/maps/api/place/photo?maxwidth=800&photoreference=abc';
    const { page, context } = await newPage(browser, [1440, 900], {
      '/api/admin/gcr/entities/zeke-s-restaurant|/api/entities/zeke-s-restaurant|/api/admin/entities': () => ({ body: {} }),
    });
    await context.route('https://maps.googleapis.com/**', (r) => r.fulfill({ status: 403, body: 'forbidden' }));
    await context.route('https://good.example.com/**', (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><rect width="40" height="30" fill="#4a90d9"/></svg>' }));
    // Render PhotosTab through the editor: stub the full-entity call.
    await context.route(`${API}/api/admin/gcr/entities/**`, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
      entity: { slug: 'zeke-s-restaurant', name: 'Zeke’s' },
      photos: [{ id: 1, url: places, caption: 'From Google' }, { id: 2, url: 'https://good.example.com/a.svg', caption: 'Ours' }],
    }) }));
    await page.goto(`${BASE}/directory/entity/zeke-s-restaurant`);
    const tab = page.locator('button', { hasText: /Photos/ }).first();
    await tab.waitFor({ timeout: 8000 }).catch(() => {});
    await tab.click().catch(() => {});
    await page.waitForTimeout(1500);
    const hasBadge = await page.locator('text=/broken source image/').count();
    check(hasBadge >= 1, `Photos: broken Google Places photo gets a "broken source image" badge (${hasBadge})`);
    if (hasBadge) {
      check(await page.locator('.photo-card').count() === 2, 'Photos: both cards still listed');
      await page.check('.photos-filter input');
      check(await page.locator('.photo-card').count() === 1, 'Photos: "Show broken" filters to the broken one');
    }
    await shot(page, 'photos-broken-badge');
    await context.close();
  }
  {
    const { page, context } = await newPage(browser, [1440, 900], {
      '/api/admin/page-modules/types': () => ({ status: 503, body: { error: 'Page modules unavailable' } }),
    });
    await page.goto(`${BASE}/directory/page-modules`);
    await page.waitForTimeout(1200);
    const t = await page.locator('main').innerText();
    check(/not set up on the database yet|not available yet/.test(t) && !/Something went wrong/.test(t), 'Page modules 503: graceful state');
    await shot(page, 'page-modules-503');
    await context.close();
  }
  for (const m of ['deployed', 'missing']) {
    mode = m;
    const { page, context } = await newPage(browser, [1440, 900]);
    await page.goto(`${BASE}/platform/bookings`);
    await page.waitForTimeout(1200);
    const t = await page.locator('main').innerText();
    check(!/no cross-business booking ledger/i.test(t) && (m === 'deployed' ? /Every booking, all businesses/.test(t) && await page.locator('table.ui-table tbody tr').count() > 0 : /Not deployed yet/.test(t)), `Bookings & availability (${m})`);
    await shot(page, `bookings-${m}`);
    await context.close();
  }
  mode = 'deployed';

  await browser.close();
} finally {
  dev.kill();
}

console.log(failures.length ? `\n${failures.length} FAILED:\n- ${failures.join('\n- ')}` : '\nAll mocked checks passed.');
process.exit(failures.length ? 1 : 0);
