#!/usr/bin/env node
// T05 — `pnpm catalog:sync` : synchronise le catalogue depuis Data Dragon (docs/catalogue.md).
//
// Usage :
//   node scripts/sync-catalog.ts [--version 16.23.1] [--cache <dir>] [--concurrency 6] [--scenario <spec>]
//
// `--scenario` (T14, répétition) transforme les sources lues : `drop-skin:<id>`, `strip-lines:<id>`,
// `drop-base:<alias>`, `skinlines-503`, séparés par des virgules (scripts/catalog/scenarios.ts).
//
// Sans --version, fige `versions[0]`. Code de sortie : 0 si publié, inchangé ou retiré (T14), 1 sinon
// (le catalogue publié n'est alors pas modifié ; détail dans reports/sync-{version}.json).

import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { syncCollectibles } from './catalog/collectibles.ts';
import { readPublished } from './catalog/published.ts';
import { parseScenarios, scenarioTransform } from './catalog/scenarios.ts';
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

const transform = scenarioTransform(parseScenarios(opt('scenario')));
const result = await syncCatalog({
  ...(transform ? { transformSource: transform } : {}),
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

// T19 : emotes, icônes et dates de sortie. Une panne de leurs sources garde la version publiée, sans échec ici.
const published = await readPublished(ROOT);
if (published.state === 'ok') {
  const extras = await syncCollectibles({ root: ROOT, fetch: (url, init) => fetch(url, init), catalog: published.catalog, log: (line) => { console.error(`· ${line}`); } });
  for (const w of extras.warnings) console.error(`⚠ ${w}`);
  const m = extras.manifest;
  console.error(`${extras.status === 'failed' ? '✘' : '✔'} emotes, icônes, objets, dates : ${extras.status}${m ? ` · ${m.emote.total} emotes, ${m.icon.total} icônes, ${m.item?.total ?? 0} objets, ${m.releases.skins} skins et ${m.releases.champions} champions datés, ajouts connus : ${m.emote.withAdded ?? 0} emotes et ${m.icon.withAdded ?? 0} icônes` : ''}`);
}
