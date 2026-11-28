// T12 — Lighthouse sur le build servi par `pnpm preview` (http://localhost:4173), via le Chromium de Playwright.
// Usage : `pnpm perf:lighthouse [label]` (preview lancé à part). Écrit un résumé par page et par format
// dans reports/perf/lighthouse-<label>.json (scores et métriques seulement, pas le rapport complet).

import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import lighthouse, { desktopConfig } from 'lighthouse';

const BASE = 'http://localhost:4173';
const PAGES = ['/', '/edit/full', '/select/lines'] as const;
const label = process.argv[2] ?? 'run';

const METRICS = ['first-contentful-paint', 'largest-contentful-paint', 'total-blocking-time', 'cumulative-layout-shift', 'speed-index'] as const;

const PORT = 9333;
// Chromium de Playwright avec un port de débogage : Lighthouse s'y connecte (pas de chrome-launcher à installer).
const browser = await chromium.launch({ args: [`--remote-debugging-port=${PORT}`] });
const out: Record<string, unknown> = {};
try {
  for (const formFactor of ['mobile', 'desktop'] as const) {
    for (const path of PAGES) {
      const result = await lighthouse(
        `${BASE}${path}`,
        { port: PORT, output: 'json', logLevel: 'error', onlyCategories: ['performance', 'accessibility', 'best-practices'] },
        formFactor === 'desktop' ? desktopConfig : undefined,
      );
      if (!result) throw new Error(`no result for ${path}`);
      const { lhr } = result;
      out[`${formFactor} ${path}`] = {
        performance: Math.round((lhr.categories.performance?.score ?? 0) * 100),
        accessibility: Math.round((lhr.categories.accessibility?.score ?? 0) * 100),
        bestPractices: Math.round((lhr.categories['best-practices']?.score ?? 0) * 100),
        ...Object.fromEntries(METRICS.map((id) => [id, lhr.audits[id]?.displayValue ?? null])),
      };
      console.log(formFactor, path, JSON.stringify(out[`${formFactor} ${path}`]));
    }
  }
} finally {
  await browser.close();
}
mkdirSync('reports/perf', { recursive: true });
writeFileSync(`reports/perf/lighthouse-${label}.json`, `${JSON.stringify({ label, date: new Date().toISOString(), lighthouse: '13.6.0', results: out }, null, 2)}\n`);
