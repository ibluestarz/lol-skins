#!/usr/bin/env node
// T05 — `pnpm catalog:sync` : synchronise le catalogue depuis Data Dragon (docs/catalogue.md).
//
// Usage :
//   node scripts/sync-catalog.ts [--version 16.23.1] [--cache <dir>] [--concurrency 6]
//
// Sans --version, fige `versions[0]`. Code de sortie : 0 si publié ou inchangé, 1 sinon
// (le catalogue publié n'est alors pas modifié ; détail dans reports/sync-{version}.json).

import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { syncCatalog } from './catalog/sync.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name: string): string | undefined => {
  const i = args.indexOf(`--${name}`);
  const v = i >= 0 ? args[i + 1] : undefined;
  return v && !v.startsWith('--') ? v : undefined;
};

const version = opt('version');
const cache = opt('cache');
const concurrency = Number(opt('concurrency') ?? 6);
if (!Number.isInteger(concurrency) || concurrency < 1) {
  console.error('--concurrency : entier ≥ 1 attendu');
  process.exit(2);
}

const result = await syncCatalog({
  root: ROOT,
  fetch: (url, init) => fetch(url, init),
  ...(version ? { version } : {}),
  cacheDir: cache ? resolve(cache) : null,
  concurrency,
  log: (line) => { console.error(`· ${line}`); },
});
const { report } = result;
for (const w of report.warnings) console.error(`⚠ ${w}`);
for (const e of report.errors) console.error(`✘ ${e}`);
const t = report.totals;
console.error(
  `${result.status === 'failed' ? '✘' : '✔'} ${result.status} · ${report.version ?? '?'} · ${t ? `${t.champions} champions, ${t.retained} entrées` : 'aucun total'}`
  + ` · ${report.durationsMs.total ?? 0} ms → ${result.reportFile}`,
);
if (result.status === 'failed') process.exit(1);
