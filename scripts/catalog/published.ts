// T05 — Catalogue publié sur disque : lecture de `public/catalog/`, cohérence
// manifeste ↔ catalogue, et échantillon d'images (HEAD).
// T06 : un catalogue publié sous un schéma antérieur reste lisible pour la comparaison
// (IDs, version, empreinte), sans être validé contre le schéma courant.

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { imageUrl } from '../../src/catalog/images.ts';
import {
  type Catalog,
  CATALOG_SCHEMA_VERSION,
  CatalogSchema,
  ContentHashSchema,
  DdragonVersionSchema,
  IMAGE_KINDS,
  type ImageKind,
  type Manifest,
  ManifestSchema,
  catalogFilePath,
  catalogPath,
} from '../../src/catalog/schema.ts';
import { type FamiliesCheck, TargetFamiliesSchema, checkFamilies, renderFamiliesDiff } from './families-check.ts';
import { type NetOptions, headStatus, pool } from './net.ts';
import { type PreviousCatalog, type RulesFixture, RulesFixtureSchema, type ValidationResult, validateCatalog } from './validate.ts';

export const PUBLIC_DIR = 'public';
export const CURRENT_PATH = 'public/catalog/current.json';
export const OVERRIDES_PATH = 'scripts/overrides.json';
export const FAMILY_MAP_PATH = 'scripts/family-map.json';
export const TARGET_FAMILIES_PATH = 'data/target-families.json';
export const FAMILIES_DIFF_PATH = 'reports/families-diff.md';
/** T14 : empreintes retirées par un retour arrière, jamais republiées par la synchro. */
export const REJECTED_PATH = 'data/catalog-rejected.json';
export const reconcilePath = (version: string): string => `reports/reconcile-${version}.json`;
export const FIXTURE_PATH = 'reports/rules-examples.json';
export const reportPath = (version: string): string => `reports/sync-${version}.json`;
/** Chemin disque d'un catalogue versionné, relatif à la racine du dépôt. */
export const catalogFile = (version: string): string => `${PUBLIC_DIR}${catalogPath(version)}`;
/** Dossier des copies à empreinte (T12), servies `immutable`. */
export const CATALOG_FILES_DIR = `${PUBLIC_DIR}/catalog-files`;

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

export const RejectedSchema = z.strictObject({
  $comment: z.string().optional(),
  entries: z.array(z.strictObject({
    contentHash: ContentHashSchema,
    version: DdragonVersionSchema,
    rejectedAt: z.iso.date(),
    reason: z.string().min(1),
  })),
});
export type Rejected = z.infer<typeof RejectedSchema>;

/** `data/catalog-rejected.json` (absent = aucune empreinte retirée). */
export async function readRejected(root: string): Promise<Rejected> {
  const text = await readTextOrNull(join(root, REJECTED_PATH));
  return text === null ? { entries: [] } : RejectedSchema.parse(JSON.parse(text));
}

/** Ce qu'on lit d'un catalogue publié sous un schéma antérieur : de quoi comparer et chaîner `previous`. */
const OutdatedManifestSchema = z.looseObject({
  schemaVersion: z.int().min(1).max(CATALOG_SCHEMA_VERSION - 1),
  version: DdragonVersionSchema,
  contentHash: ContentHashSchema,
  path: z.string(),
  previous: z.looseObject({ version: DdragonVersionSchema, contentHash: ContentHashSchema }).nullable(),
});
const OutdatedCatalogSchema = z.looseObject({
  version: DdragonVersionSchema,
  champions: z.array(z.looseObject({ id: z.int() })),
  skins: z.array(z.looseObject({ id: z.int() })),
});
export type OutdatedManifest = z.infer<typeof OutdatedManifestSchema>;

export type PublishedState =
  | { state: 'none' }
  | { state: 'invalid'; errors: string[] }
  | { state: 'outdated'; schemaVersion: number; manifest: OutdatedManifest; catalog: PreviousCatalog }
  | { state: 'ok'; manifest: Manifest; catalog: Catalog; catalogText: string };

/** Catalogue d'un schéma antérieur, lu sans validation stricte (`null` s'il est illisible). */
async function readOutdated(root: string, raw: unknown): Promise<PublishedState | null> {
  const m = OutdatedManifestSchema.safeParse(raw);
  if (!m.success) return null;
  const text = await readTextOrNull(join(root, PUBLIC_DIR, m.data.path));
  if (text === null) return null;
  const c = OutdatedCatalogSchema.safeParse(JSON.parse(text));
  if (!c.success || c.data.version !== m.data.version) return null;
  return { state: 'outdated', schemaVersion: m.data.schemaVersion, manifest: m.data, catalog: c.data };
}

/** État publié : `current.json` et le catalogue qu'il désigne, contrôlés l'un contre l'autre. */
export async function readPublished(root: string): Promise<PublishedState> {
  const manifestText = await readTextOrNull(join(root, CURRENT_PATH));
  if (manifestText === null) return { state: 'none' };
  const rawManifest: unknown = JSON.parse(manifestText);
  const outdated = await readOutdated(root, rawManifest);
  if (outdated) return outdated;
  const m = ManifestSchema.safeParse(rawManifest);
  if (!m.success) return { state: 'invalid', errors: m.error.issues.map((i) => `${CURRENT_PATH} : ${i.path.join('.')} — ${i.message}`) };
  const manifest = m.data;
  const catalogText = await readTextOrNull(join(root, PUBLIC_DIR, manifest.path));
  if (catalogText === null) return { state: 'invalid', errors: [`${CURRENT_PATH} désigne ${manifest.path}, introuvable`] };
  const c = CatalogSchema.safeParse(JSON.parse(catalogText));
  if (!c.success) return { state: 'invalid', errors: c.error.issues.slice(0, 20).map((i) => `${manifest.path} : ${i.path.join('.')} — ${i.message}`) };
  const catalog = c.data;
  const errors: string[] = [];
  if (manifest.path !== catalogFilePath(catalog.contentHash)) errors.push(`manifeste : path ${manifest.path} ≠ ${catalogFilePath(catalog.contentHash)}`);
  // La copie canonique par version et la copie à empreinte sont identiques, octet pour octet.
  const canonicalText = await readTextOrNull(join(root, catalogFile(catalog.version)));
  if (canonicalText !== catalogText) errors.push(`${catalogPath(catalog.version)} diffère de ${manifest.path} (ou manque)`);
  for (const k of ['version', 'cdragonPatch', 'locale', 'contentHash'] as const) {
    if (manifest[k] !== catalog[k]) errors.push(`manifeste : ${k} ${manifest[k]} ≠ catalogue ${catalog[k]}`);
  }
  const totals = {
    champions: catalog.champions.length,
    skins: catalog.skins.length,
    bases: catalog.skins.filter((s) => s.isBase).length,
    lines: catalog.families.filter((f) => f.listed).length,
  };
  if (JSON.stringify(manifest.totals) !== JSON.stringify(totals)) errors.push(`manifeste : totals ${JSON.stringify(manifest.totals)} ≠ catalogue ${JSON.stringify(totals)}`);
  // T14 : le précédent peut être de la même version (enrichissement tardif), jamais le catalogue courant lui-même.
  if (manifest.previous?.contentHash === manifest.contentHash) errors.push('manifeste : previous désigne le catalogue courant');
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
  if (published.state === 'outdated') {
    return { catalog: null, manifest: null, errors: [`${CURRENT_PATH} : schéma ${published.schemaVersion} antérieur au schéma ${CATALOG_SCHEMA_VERSION} : lancer pnpm catalog:sync`], warnings: [], diff: null, images: null };
  }
  const { manifest, catalog } = published;

  const warnings: string[] = [];
  let previous: PreviousCatalog | null = null;
  if (manifest.previous) {
    // T14 : le précédent peut être de la même version (enrichissement tardif) ; sa copie à empreinte est gardée
    // par la synchro pour le retour arrière, la copie par version sert de repli (catalogues d'avant T14).
    const text = (await readTextOrNull(join(root, PUBLIC_DIR, catalogFilePath(manifest.previous.contentHash))))
      ?? (await readTextOrNull(join(root, catalogFile(manifest.previous.version))));
    if (text === null) {
      warnings.push(`catalogue précédent ${manifest.previous.version} non archivé : comparaison impossible`);
    } else {
      // Un catalogue archivé peut dater d'un schéma antérieur : seuls ses IDs servent à la comparaison.
      const archived = OutdatedCatalogSchema.extend({ contentHash: ContentHashSchema }).parse(JSON.parse(text));
      previous = archived;
      if (archived.contentHash !== manifest.previous.contentHash) {
        warnings.push(`catalogue précédent ${manifest.previous.version} : empreinte ${archived.contentHash} ≠ manifeste ${manifest.previous.contentHash}`);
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

/**
 * `pnpm catalog:check-families` : familles du catalogue publié contre data/target-families.json.
 * Hors ligne. Renvoie le rapport Markdown à écrire dans reports/families-diff.md.
 */
export async function checkPublishedFamilies(root: string): Promise<{ check: FamiliesCheck | null; markdown: string | null; errors: string[] }> {
  const published = await readPublished(root);
  if (published.state !== 'ok') {
    const why = published.state === 'none' ? `${CURRENT_PATH} absent` : published.state === 'outdated' ? `schéma ${published.schemaVersion} antérieur` : published.errors.join(' ; ');
    return { check: null, markdown: null, errors: [`catalogue publié inutilisable (${why}) : lancer pnpm catalog:sync`] };
  }
  const text = await readTextOrNull(join(root, TARGET_FAMILIES_PATH));
  if (text === null) return { check: null, markdown: null, errors: [`${TARGET_FAMILIES_PATH} absent`] };
  const target = TargetFamiliesSchema.parse(JSON.parse(text));
  const check = checkFamilies(published.catalog, target);
  // T14 : une famille qui franchit le seuil (« extra ») n'est pas bloquante ; elle part en PR vers la liste cible.
  const errors = check.gaps.filter((g) => !g.documented && g.kind !== 'extra').map((g) => `famille « ${g.name} » : écart ${g.kind} non documenté`);
  return { check, markdown: renderFamiliesDiff(check, target), errors };
}
