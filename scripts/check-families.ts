#!/usr/bin/env node
// T06 — `pnpm catalog:check-families` : compare les familles du catalogue publié à la
// liste cible data/target-families.json et écrit reports/families-diff.md.
//
// Hors ligne (CI). Code de sortie : 0 si chaque écart est documenté, 1 sinon.

import { writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FAMILIES_DIFF_PATH, checkPublishedFamilies } from './catalog/published.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { check, markdown, errors } = await checkPublishedFamilies(ROOT);
if (markdown !== null) await writeFile(join(ROOT, FAMILIES_DIFF_PATH), markdown);
for (const e of errors) console.error(`✘ ${e}`);
if (check) {
  console.error(`${check.ok ? '✔' : '✘'} ${check.version} · ${check.listed}/${check.targets} familles cibles proposées · ${check.gaps.length} écart(s), ${errors.length} non documenté(s) → ${FAMILIES_DIFF_PATH}`);
}
if (errors.length) process.exit(1);
