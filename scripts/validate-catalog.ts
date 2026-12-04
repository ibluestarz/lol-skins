#!/usr/bin/env node
// T05 — `pnpm catalog:validate` : valide le catalogue publié (docs/catalogue.md).
//
// Hors ligne par défaut (CI) : schéma, invariants, empreinte, manifeste, catalogue précédent,
// fixture T01. `--images N` ajoute un HEAD sur un échantillon de N entrées (loading + splash).
//
// Usage :
//   node scripts/validate-catalog.ts [--images 40]
//
// Code de sortie : 0 si aucun écart bloquant, 1 sinon.

import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateCollectibles } from './catalog/collectibles.ts';
import { validatePublished } from './catalog/published.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const i = args.indexOf('--images');
const images = i >= 0 ? Number(args[i + 1]) : 0;
if (!Number.isInteger(images) || images < 0) {
  console.error('--images : entier ≥ 0 attendu');
  process.exit(2);
}

const r = await validatePublished(ROOT, { images, net: { fetch: (url, init) => fetch(url, init) } });
for (const w of r.warnings) console.error(`⚠ ${w}`);
for (const e of r.errors) console.error(`✘ ${e}`);
if (r.catalog && r.manifest) {
  const bases = r.catalog.skins.filter((s) => s.isBase).length;
  console.error(`${r.errors.length ? '✘' : '✔'} ${r.manifest.version} · ${r.catalog.champions.length} champions · ${r.catalog.skins.length} entrées (${bases} bases) · ${r.catalog.contentHash}`);
  if (r.images) console.error(`  images : ${r.images.checked - r.images.failed.length}/${r.images.checked} → 200`);
}
// T19 : emotes, icônes et dates de sortie publiées.
const extras = await validateCollectibles(ROOT);
for (const e of extras.errors) console.error(`✘ ${e}`);
if (extras.manifest) console.error(`${extras.errors.length ? '✘' : '✔'} ${extras.manifest.emote.total} emotes, ${extras.manifest.icon.total} icônes, ${extras.manifest.item?.total ?? 0} objets, ${extras.manifest.releases.skins} skins et ${extras.manifest.releases.champions} champions datés, ajouts connus : ${extras.manifest.emote.withAdded ?? 0} emotes et ${extras.manifest.icon.withAdded ?? 0} icônes`);
if (r.errors.length || extras.errors.length) process.exit(1);
