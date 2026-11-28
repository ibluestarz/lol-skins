// T12 — Mesures de performance (`pnpm perf`, voir playwright.perf.config.ts et reports/perf.md).
// Chaque projet écrit ses résultats dans reports/perf/<PERF_LABEL>-<projet>.json.
// Les callbacks de page.evaluate et addInitScript s'exécutent dans le navigateur.
/// <reference lib="dom" />
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { type CDPSession, expect, type Page, test } from '@playwright/test';

const LABEL = process.env.PERF_LABEL ?? 'run';
const STORE_KEY = 'league-of-skins:v1';
/** Rang très rempli du ticket : 500 cartes en S (mode Full). */
const RANKED = 500;

const catalog = JSON.parse(readFileSync(new URL('../../public/catalog/16.23.1/catalog.json', import.meta.url), 'utf8')) as {
  skins: { id: number }[];
};
const fiveHundred = catalog.skins.map((s) => s.id).sort((a, b) => a - b).slice(0, RANKED);

const results: Record<string, unknown> = {};

// Playwright exige un motif de déstructuration pour le premier argument.
// eslint-disable-next-line no-empty-pattern
test.afterAll(({}, info) => {
  mkdirSync('reports/perf', { recursive: true });
  writeFileSync(`reports/perf/${LABEL}-${info.project.name}.json`, `${JSON.stringify({ label: LABEL, project: info.project.name, date: new Date().toISOString(), results }, null, 2)}\n`);
  for (const k of Object.keys(results)) Reflect.deleteProperty(results, k);
});

/** Mobile milieu de gamme : processeur 4× plus lent (comme Lighthouse) ; desktop sans bridage. */
const cpuRate = (projectName: string): number => (projectName.startsWith('mobile') ? 4 : 1);

async function throttle(page: Page, rate: number, fast3g: boolean): Promise<CDPSession> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });
  if (fast3g) {
    // Préréglage « Fast 3G » de Chrome DevTools.
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 562.5, downloadThroughput: (1.6 * 1024 * 1024 * 0.9) / 8, uploadThroughput: (750 * 1024 * 0.9) / 8 });
  }
  return cdp;
}

/** Observateurs posés avant tout script : LCP, FCP, tâches longues, interactions (Event Timing) et longues frames. */
async function observe(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __perf: { lcp: number; fcp: number; longtasks: [number, number][]; events: [string, number, number][]; frames: [number, number][] } };
    w.__perf = { lcp: 0, fcp: 0, longtasks: [], events: [], frames: [] };
    const on = (type: string, cb: (e: PerformanceEntry) => void, extra: Record<string, unknown> = {}) => {
      try {
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) cb(e);
        }).observe({ type, buffered: true, ...extra });
      } catch {
        // Type non pris en charge : ignoré.
      }
    };
    on('largest-contentful-paint', (e) => {
      w.__perf.lcp = e.startTime;
    });
    on('paint', (e) => {
      if (e.name === 'first-contentful-paint') w.__perf.fcp = e.startTime;
    });
    on('longtask', (e) => {
      w.__perf.longtasks.push([e.startTime, e.duration]);
    });
    on(
      'event',
      (e) => {
        const ev = e as PerformanceEventTiming & { interactionId?: number };
        if (ev.interactionId) w.__perf.events.push([ev.name, ev.startTime, ev.duration]);
      },
      { durationThreshold: 16 },
    );
    on('long-animation-frame', (e) => {
      w.__perf.frames.push([e.startTime, e.duration]);
    });
  });
}

interface Perf { lcp: number; fcp: number; longtasks: [number, number][]; events: [string, number, number][]; frames: [number, number][] }
const readPerf = (page: Page) => page.evaluate(() => (window as unknown as { __perf: Perf }).__perf);
const round = (n: number) => Math.round(n);

/** INP approché sur une fenêtre : la plus longue interaction (peu d'interactions, donc pas de 98e centile). */
function windowStats(p: Perf, from: number) {
  const events = p.events.filter(([, start]) => start >= from);
  const frames = p.frames.filter(([start]) => start >= from);
  return {
    inp: round(Math.max(0, ...events.map(([, , d]) => d))),
    worstEvent: events.sort((a, b) => b[2] - a[2])[0]?.[0] ?? null,
    worstFrame: round(Math.max(0, ...frames.map(([, d]) => d))),
    framesOver50: frames.filter(([, d]) => d > 50).length,
  };
}

async function seedFullWith500(page: Page) {
  const draft = {
    schemaVersion: 1,
    catalogVersion: '16.23.1',
    title: 'My Full Collection',
    tiers: [
      { id: 't1', label: 'S', color: '#E9A07A', items: fiveHundred },
      { id: 't2', label: 'A', color: '#E6C36A', items: [] },
      { id: 't3', label: 'B', color: '#B6D58F', items: [] },
      { id: 't4', label: 'C', color: '#86C8DA', items: [] },
      { id: 't5', label: 'D', color: '#B4ACE3', items: [] },
    ],
    choice: {},
  };
  await page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem('perf-seeded')) {
        localStorage.setItem(key as string, value as string);
        sessionStorage.setItem('perf-seeded', '1');
      }
    },
    [STORE_KEY, JSON.stringify({ v: 1, drafts: { 'full:all': draft }, lastScope: { full: 'full:all' }, savedAt: '2026-11-28T00:00:00.000Z' })],
  );
}

const sCards = (page: Page) => page.getByRole('list', { name: 'Tier S', exact: true }).locator('[data-card-key]');

test('home on fast 3G: FCP, LCP, interactive (quiet main thread)', async ({ page }, info) => {
  await observe(page);
  await throttle(page, cpuRate(info.project.name), true);
  await page.goto('/', { waitUntil: 'load' });
  await expect(page.getByRole('navigation', { name: 'Tier list modes' }).getByRole('link')).toHaveCount(6);
  // Fenêtre de calme de 5 s (définition du TTI) après le chargement.
  await page.waitForTimeout(5000);
  const p = await readPerf(page);
  const lastLong = p.longtasks.reduce((end, [s, d]) => Math.max(end, s + d), 0);
  const tbt = p.longtasks.filter(([s]) => s >= p.fcp).reduce((sum, [, d]) => sum + Math.max(0, d - 50), 0);
  const nav = await page.evaluate(() => {
    const n = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    return n ? { domContentLoaded: n.domContentLoadedEventEnd, load: n.loadEventEnd } : null;
  });
  const bytes = await page.evaluate(() =>
    (performance.getEntriesByType('resource') as PerformanceResourceTiming[]).reduce<Record<string, number>>(
      (acc, r) => {
        const kind = r.name.includes('/catalog') ? 'catalog' : r.initiatorType === 'img' ? 'img' : r.initiatorType === 'script' ? 'script' : 'other';
        acc[kind] = (acc[kind] ?? 0) + r.transferSize;
        return acc;
      },
      {},
    ),
  );
  const requests = await page.evaluate(() => (performance.getEntriesByType('resource') as PerformanceResourceTiming[]).map((r) => new URL(r.name).pathname).filter((p) => p.startsWith('/catalog')));
  results.home = { fcp: round(p.fcp), lcp: round(p.lcp), interactive: round(Math.max(p.fcp, lastLong)), tbt: round(tbt), ...nav, bytes, catalogRequests: requests };
});

test('Full with 500 cards in S: render, drag INP, Move to… INP, scroll', async ({ page }, info) => {
  const mobile = info.project.name.startsWith('mobile');
  await seedFullWith500(page);
  await observe(page);
  await throttle(page, cpuRate(info.project.name), false);

  await page.goto('/edit/full');
  const renderedAt = await page.waitForFunction(
    () => document.querySelectorAll('[aria-labelledby="tier-heading-t1"] [data-card-key]').length === 500 && performance.now(),
    undefined,
    { timeout: 120_000, polling: 'raf' },
  );
  const render = round((await renderedAt.jsonValue()) as number);
  await page.locator('.los-toast .los-clear').click().catch(() => undefined);
  await page.waitForTimeout(1500);
  const loadLong = (await readPerf(page)).longtasks.reduce((m, [, d]) => Math.max(m, d), 0);

  // Glisser une carte de S vers une autre place de S.
  const first = sCards(page).nth(0);
  const target = sCards(page).nth(5);
  await first.scrollIntoViewIfNeeded();
  const from = await first.boundingBox();
  const to = await target.boundingBox();
  if (!from || !to) throw new Error('no box');
  let mark = await page.evaluate(() => performance.now());
  if (mobile) {
    const cdp = await page.context().newCDPSession(page);
    const at = (x: number, y: number) => [{ x: Math.round(x), y: Math.round(y) }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(from.x + 30, from.y + 40) });
    await page.waitForTimeout(320);
    for (let i = 1; i <= 14; i++) {
      const x = from.x + 30 + ((to.x + to.width - 8 - (from.x + 30)) * i) / 14;
      const y = from.y + 40 + ((to.y + 40 - (from.y + 40)) * i) / 14;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(x, y) });
      await page.waitForTimeout(16);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.mouse.move(from.x + 40, from.y + 50);
    await page.mouse.down();
    await page.mouse.move(from.x + 52, from.y + 50, { steps: 2 });
    await page.mouse.move(to.x + to.width - 8, to.y + 50, { steps: 20 });
    await page.mouse.up();
  }
  await page.waitForTimeout(1200);
  const drag = windowStats(await readPerf(page), mark);

  // « Move to… » : ouvrir le dialogue (clic sur une carte), puis valider.
  mark = await page.evaluate(() => performance.now());
  await sCards(page).nth(10).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: /^A \d+ cards?$/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Move here' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await page.waitForTimeout(800);
  const move = windowStats(await readPerf(page), mark);

  // Défilement de toute la page (rang de plus de 300 cartes, recette §2).
  mark = await page.evaluate(() => performance.now());
  await page.evaluate(async () => {
    window.scrollTo(0, 0);
    const step = Math.max(200, Math.round(window.innerHeight * 0.6));
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }
  });
  await page.waitForTimeout(500);
  const scroll = windowStats(await readPerf(page), mark);

  results.full500 = { renderMs: render, longestLoadTask: round(loadLong), drag, moveTo: move, scroll };
});
