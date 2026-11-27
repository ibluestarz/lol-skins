// T05 — Catalogue publié sur disque : lecture de `public/catalog/`, cohérence
// manifeste ↔ catalogue, et échantillon d'images (HEAD).

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { imageUrl } from '../../src/catalog/images.ts';
import {
  type Catalog,
  CatalogSchema,
  IMAGE_KINDS,
  type ImageKind,
  type Manifest,
  ManifestSchema,
  catalogPath,
} from '../../src/catalog/schema.ts';
import { type NetOptions, headStatus, pool } from './net.ts';
import { type RulesFixture, RulesFixtureSchema, type ValidationResult, validateCatalog } from './validate.ts';

export const PUBLIC_DIR = 'public';
export const CURRENT_PATH = 'public/catalog/current.json';
export const OVERRIDES_PATH = 'scripts/overrides.json';
export const FIXTURE_PATH = 'reports/rules-examples.json';
export const reportPath = (version: string): string => `reports/sync-${version}.json`;
/** Chemin disque d'un catalogue versionné, relatif à la racine du dépôt. */
export const catalogFile = (version: string): string => `${PUBLIC_DIR}${catalogPath(version)}`;

const isMissing = (err: unknown): boolean => (err as NodeJS.ErrnoException | null)?.code === 'ENOENT';

/** Texte d'un fichier, ou `null` s'il n'existe pas. */
export async function readTextOrNull(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf8');
  } catch (err) {
    if (isMissing(err)) return null;
    throw err;
  }
}

export async function readFixture(root: string): Promise<RulesFixture | null> {
  const text = await readTextOrNull(join(root, FIXTURE_PATH));
  return text === null ? null : RulesFixtureSchema.parse(JSON.parse(text));
}

export type PublishedState =
  | { state: 'none' }
  | { state: 'invalid'; errors: string[] }
  | { state: 'ok'; manifest: Manifest; catalog: Catalog; catalogText: string };

/** État publié : `current.json` et le catalogue qu'il désigne, contrôlés l'un contre l'autre. */
export async function readPublished(root: string): Promise<PublishedState> {
  const manifestText = await readTextOrNull(join(root, CURRENT_PATH));
  if (manifestText === null) return { state: 'none' };
  const m = ManifestSchema.safeParse(JSON.parse(manifestText));
  if (!m.success) return { state: 'invalid', errors: m.error.issues.map((i) => `${CURRENT_PATH} : ${i.path.join('.')} — ${i.message}`) };
  const manifest = m.data;
  const catalogText = await readTextOrNull(join(root, PUBLIC_DIR, manifest.path));
  if (catalogText === null) return { state: 'invalid', errors: [`${CURRENT_PATH} désigne ${manifest.path}, introuvable`] };
  const c = CatalogSchema.safeParse(JSON.parse(catalogText));
  if (!c.success) return { state: 'invalid', errors: c.error.issues.slice(0, 20).map((i) => `${manifest.path} : ${i.path.join('.')} — ${i.message}`) };
  const catalog = c.data;
  const errors: string[] = [];
  if (manifest.path !== catalogPath(catalog.version)) errors.push(`manifeste : path ${manifest.path} ≠ ${catalogPath(catalog.version)}`);
  for (const k of ['version', 'cdragonPatch', 'locale', 'contentHash'] as const) {
    if (manifest[k] !== catalog[k]) errors.push(`manifeste : ${k} ${manifest[k]} ≠ catalogue ${catalog[k]}`);
  }
  const totals = { champions: catalog.champions.length, skins: catalog.skins.length, bases: catalog.skins.filter((s) => s.isBase).length };
  if (JSON.stringify(manifest.totals) !== JSON.stringify(totals)) errors.push(`manifeste : totals ${JSON.stringify(manifest.totals)} ≠ catalogue ${JSON.stringify(totals)}`);
  if (manifest.previous?.version === manifest.version) errors.push('manifeste : previous désigne la version courante');
  return errors.length ? { state: 'invalid', errors } : { state: 'ok', manifest, catalog, catalogText };
}

/**
 * Échantillon déterministe d'images : toutes les entrées de Swain et Fizz (numéros à
 * trous, scénario 2), toutes celles qui portent un correctif, puis des entrées réparties
 * régulièrement sur le catalogue jusqu'à `size` entrées. Chaque entrée = loading + splash.
 */
export function imageSample(catalog: Catalog, size: number): { skinId: number; kind: ImageKind; url: string }[] {
  const aliasOf = new Map(catalog.champions.map((c) => [c.id, c]));
  const must = new Set(catalog.champions.filter((c) => c.alias === 'Swain' || c.alias === 'Fizz').map((c) => c.id));
  const picked = new Set<number>(catalog.skins.filter((s) => must.has(s.championId) || s.imageAlias).map((s) => s.id));
  const rest = catalog.skins.filter((s) => !picked.has(s.id));
  const extra = Math.max(0, Math.min(size - picked.size, rest.length));
  for (let i = 0; i < extra; i++) picked.add((rest[Math.floor((i * rest.length) / extra)] as Catalog['skins'][number]).id);
  return catalog.skins
    .filter((s) => picked.has(s.id))
    .flatMap((s) => IMAGE_KINDS.map((kind) => ({ skinId: s.id, kind, url: imageUrl(aliasOf.get(s.championId) as Catalog['champions'][number], s, kind) })));
}

export interface PublishedValidation extends ValidationResult {
  manifest: Manifest | null;
  images: { checked: number; failed: { skinId: number; kind: ImageKind; url: string; status: number }[] } | null;
}

/** `pnpm catalog:validate` : le catalogue publié, son manifeste, le précédent, la fixture T01 et, si demandé, des images. */
export async function validatePublished(
  root: string,
  opts: { images?: number; net?: NetOptions; concurrency?: number } = {},
): Promise<PublishedValidation> {
  const published = await readPublished(root);
  if (published.state === 'none') return { catalog: null, manifest: null, errors: [`${CURRENT_PATH} absent : lancer pnpm catalog:sync`], warnings: [], diff: null, images: null };
  if (published.state === 'invalid') return { catalog: null, manifest: null, errors: published.errors, warnings: [], diff: null, images: null };
  const { manifest, catalog } = published;

  const warnings: string[] = [];
  let previous: Catalog | null = null;
  if (manifest.previous) {
    const text = await readTextOrNull(join(root, catalogFile(manifest.previous.version)));
    if (text === null) {
      warnings.push(`catalogue précédent ${manifest.previous.version} non archivé : comparaison impossible`);
    } else {
      previous = CatalogSchema.parse(JSON.parse(text));
      if (previous.contentHash !== manifest.previous.contentHash) {
        warnings.push(`catalogue précédent ${manifest.previous.version} : empreinte ${previous.contentHash} ≠ manifeste ${manifest.previous.contentHash}`);
      }
    }
  }
  const result = validateCatalog(catalog, { previous, fixture: await readFixture(root) });
  result.warnings.unshift(...warnings);

  let images: PublishedValidation['images'] = null;
  if (opts.images && opts.images > 0) {
    if (!opts.net) throw new Error('validatePublished : images demandées sans réseau');
    const net = opts.net;
    const jobs = imageSample(catalog, opts.images);
    const statuses = await pool(jobs, opts.concurrency ?? 6, (j) => headStatus(j.url, net));
    const failed = jobs.map((j, i) => ({ ...j, status: statuses[i] ?? 0 })).filter((j) => j.status !== 200);
    for (const f of failed) result.errors.push(`image ${f.skinId} ${f.kind} → ${f.status} ${f.url}`);
    images = { checked: jobs.length, failed };
  }
  return { ...result, manifest, images };
}
