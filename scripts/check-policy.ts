#!/usr/bin/env node
// T14 — `pnpm policy:check` : veille des mentions légales Riot (scripts/policy-watch.ts, docs/policy.md).
// Réseau requis. Lancée par le workflow Catalog avant toute publication : une dérive la bloque, et l'issue
// `catalog-sync` demande de relire docs/policy.md.
//
// Usage : node scripts/check-policy.ts [--summary-out FILE]
// Code de sortie : 0 si tout est inchangé, 1 sinon (dérive ou page injoignable).

import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkPolicy, fetchPolicyText } from './policy-watch.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const policyMd = await readFile(join(ROOT, 'docs/policy.md'), 'utf8');

let code = 0;
let lines: string[];
try {
  const r = await checkPolicy(policyMd, (url) => fetchPolicyText(url));
  lines = r.checks.map(([name, ok]) => `${ok ? '✔' : '✘'} ${name}`);
  for (const q of r.staleQuotes) lines.push(`  citation introuvable en ligne : « ${q.slice(0, 90)}… »`);
  if (!r.ok) {
    lines.push('✘ Dérive des mentions ou des politiques Riot : relire docs/policy.md (§2 à §4) et src/legal.ts avant de republier.');
    code = 1;
  }
} catch (err) {
  lines = [`✘ page de politique injoignable : ${err instanceof Error ? err.message : String(err)}`];
  code = 1;
}
for (const l of lines) console.error(l);
const markdown = ['### Veille des mentions Riot', '', ...lines.map((l) => `- ${l}`), ''].join('\n');
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, markdown);
// `--summary-out FILE` : corps de l'issue `catalog-sync` en cas de dérive (workflow Catalog).
const i = process.argv.indexOf('--summary-out');
const out = i >= 0 ? process.argv[i + 1] : undefined;
if (out) {
  await mkdir(dirname(resolve(out)), { recursive: true });
  await writeFile(resolve(out), markdown);
}
process.exit(code);
