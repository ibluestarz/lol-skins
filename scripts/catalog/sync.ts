// T05/T06 — Synchronisation : Data Dragon (version figée) + CommunityDragon (rareté, familles)
// → public/catalog/{version}/catalog.json, public/catalog/current.json, reports/sync-{version}.json
// et reports/reconcile-{version}.json.
//
// Publication atomique : rien n'est écrit dans public/catalog/ tant que la construction,
// les images (HEAD de chaque URL) et la validation ne sont pas vertes. Le manifeste est
// écrit en dernier, par renommage. Un échec laisse le catalogue publié intact.

import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { imageUrl } from '../../src/catalog/images.ts';
import {
  type Catalog,
  IMAGE_KINDS,
  type ImageKind,
  type Manifest,
  OverridesSchema,
  catalogFilePath,
} from '../../src/catalog/schema.ts';
import { buildCatalog, VersionsSchema } from './build.ts';
import { FamilyMapSchema, reconcileWarnings } from './families.ts';
import type { BuildStats } from './build.ts';
import { formatRecords } from './canonical-json.ts';
import { type FetchLike, type NetOptions, getJson, headStatus, pool } from './net.ts';
import {
  CATALOG_FILES_DIR,
  CURRENT_PATH,
  FAMILY_MAP_PATH,
  OVERRIDES_PATH,
  PUBLIC_DIR,
  catalogFile,
  readFixture,
  readPublished,
  readTextOrNull,
  reconcilePath,
  reportPath,
} from './published.ts';
// Contrat T01 : la synchro doit retenir exactement les mêmes entrées que l'implémentation de référence.
import { buildReference, buildReferenceIds } from './reference.ts';
import { type CatalogDiff, validateCatalog } from './validate.ts';

export const DDRAGON = 'https://ddragon.leagueoflegends.com';
export const CDRAGON = 'https://raw.communitydragon.org';
export const DEFAULT_LOCALE = 'en_US';

export interface SyncOptions {
  /** Racine du dépôt. */
  root: string;
  fetch: FetchLike;
  /** Version Data Dragon à figer ; défaut : `versions[0]`. */
  version?: string;
  locale?: string;
  /** Cache des JSON figés par version (jamais `versions.json`). */
  cacheDir?: string | null;
  /** Requêtes simultanées (défaut 6). */
  concurrency?: number;
  now?: () => Date;
  net?: Partial<Omit<NetOptions, 'fetch'>>;
  log?: (line: string) => void;
}

export type SyncStatus = 'published' | 'unchanged' | 'failed';

export interface SyncReport {
  generatedBy: 'scripts/sync-catalog.ts';
  status: SyncStatus;
  version: string | null;
  cdragonPatch: string | null;
  locale: string;
  startedAt: string;
  finishedAt: string;
  durationsMs: Record<string, number>;
  sources: Record<string, string>;
  contentHash: string | null;
  previous: { version: string; contentHash: string } | null;
  totals: (BuildStats & { champions: number; nonBase: number }) | null;
  images: { checked: number; ok: number; overridden: number; failed: number; staleOverrides: string[] } | null;
  /** Fraîcheur et couverture des familles (T06), recopiées dans le manifeste. */
  familiesCoverage: Manifest['familiesCoverage'] | null;
  diff: CatalogDiff | null;
  written: string[];
  warnings: string[];
  errors: string[];
}

export interface SyncResult {
  status: SyncStatus;
  report: SyncReport;
  reportFile: string;
}

/** Correspondance Data Dragon → CommunityDragon par major.minor, toujours explicite (gaps G09). */
export const cdragonPatchOf = (version: string): string => version.split('.').slice(0, 2).join('.');

export const sourceUrls = (version: string, locale: string): Record<'championFull' | 'champion' | 'cdSkins' | 'cdSkinlines', string> => ({
  championFull: `${DDRAGON}/cdn/${version}/data/${locale}/championFull.json`,
  champion: `${DDRAGON}/cdn/${version}/data/${locale}/champion.json`,
  cdSkins: `${CDRAGON}/${cdragonPatchOf(version)}/plugins/rcp-be-lol-game-data/global/default/v1/skins.json`,
  cdSkinlines: `${CDRAGON}/${cdragonPatchOf(version)}/plugins/rcp-be-lol-game-data/global/default/v1/skinlines.json`,
});

async function writeAtomic(path: string, text: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const tmp = `${path}.tmp-${process.pid}`;
  await writeFile(tmp, text);
  await rename(tmp, path);
}

const message = (err: unknown): string => (err instanceof Error ? err.message : String(err));

export async function syncCatalog(opts: SyncOptions): Promise<SyncResult> {
  const now = opts.now ?? (() => new Date());
  const log = opts.log ?? (() => undefined);
  const net: NetOptions = { ...opts.net, fetch: opts.fetch };
  const concurrency = opts.concurrency ?? 6;
  const locale = opts.locale ?? DEFAULT_LOCALE;
  const started = now();
  const t0 = performance.now();
  let lap = t0;
  const durationsMs: Record<string, number> = {};
  const phase = (name: string): void => {
    const t = performance.now();
    durationsMs[name] = Math.round(t - lap);
    lap = t;
  };

  const report: SyncReport = {
    generatedBy: 'scripts/sync-catalog.ts',
    status: 'failed',
    version: opts.version ?? null,
    cdragonPatch: null,
    locale,
    startedAt: started.toISOString(),
    finishedAt: '',
    durationsMs,
    sources: { versions: `${DDRAGON}/api/versions.json` },
    contentHash: null,
    previous: null,
    totals: null,
    images: null,
    familiesCoverage: null,
    diff: null,
    written: [],
    warnings: [],
    errors: [],
  };

  const finish = async (status: SyncStatus): Promise<SyncResult> => {
    report.status = status;
    report.finishedAt = now().toISOString();
    durationsMs.total = Math.round(performance.now() - t0);
    const file = reportPath(report.version ?? 'unresolved');
    await writeAtomic(join(opts.root, file), `${JSON.stringify(report, null, 2)}\n`);
    return { status, report, reportFile: file };
  };

  const loadJson = async (name: string, url: string, version: string): Promise<unknown> => {
    const file = opts.cacheDir ? join(opts.cacheDir, `${name}-${version}.json`) : null;
    if (file) {
      const cached = await readTextOrNull(file);
      if (cached !== null) return JSON.parse(cached) as unknown;
    }
    const json = await getJson(url, net);
    if (file) await writeAtomic(file, JSON.stringify(json));
    return json;
  };

  try {
    // 1. Version figée -------------------------------------------------------
    const versions = VersionsSchema.parse(await getJson(report.sources.versions as string, net));
    const [latest] = versions;
    const version = opts.version ?? latest;
    if (version === undefined || !versions.includes(version)) {
      report.errors.push(`version ${version ?? '?'} absente de versions.json (dernière : ${latest ?? '?'})`);
      return await finish('failed');
    }
    report.version = version;
    const cdragonPatch = cdragonPatchOf(version);
    report.cdragonPatch = cdragonPatch;
    const urls = sourceUrls(version, locale);
    Object.assign(report.sources, urls);
    log(`version figée : Data Dragon ${version} (${locale}), CommunityDragon ${cdragonPatch}`);
    phase('resolve');

    // 2. Sources ---------------------------------------------------------------
    const [full, index, cdSkins, skinlines] = await Promise.all([
      loadJson('championFull', urls.championFull, version),
      loadJson('champion', urls.champion, version),
      loadJson('cdSkins', urls.cdSkins, cdragonPatch).catch((err: unknown) => {
        throw new Error(`CommunityDragon ${cdragonPatch} indisponible (gaps G09 : jamais « latest ») — ${message(err)}`);
      }),
      // Repli T06 étape 5 : sans skinlines.json, les familles viennent quand même de skins.json
      // (skinLines) et de la dernière table validée ; seuls les noms ne sont pas revérifiés.
      loadJson('cdSkinlines', urls.cdSkinlines, cdragonPatch).catch((err: unknown) => {
        log(`skinlines.json indisponible, repli sur ${FAMILY_MAP_PATH} — ${message(err)}`);
        return null;
      }),
    ]);
    const overrides = OverridesSchema.parse(JSON.parse(await readFile(join(opts.root, OVERRIDES_PATH), 'utf8')));
    const familyMap = FamilyMapSchema.parse(JSON.parse(await readFile(join(opts.root, FAMILY_MAP_PATH), 'utf8')));
    phase('fetch');

    // 3–4. Construction ---------------------------------------------------------
    const built = buildCatalog({ version, cdragonPatch, locale, full, index, cdSkins, skinlines, familyMap, overrides });
    const { catalog, stats } = built;
    report.errors.push(...built.errors);
    report.contentHash = catalog.contentHash;
    report.totals = { ...stats, champions: catalog.champions.length, nonBase: catalog.skins.length - stats.bases };
    report.familiesCoverage = built.coverage;
    report.warnings.push(...reconcileWarnings(built.reconcile));
    await writeAtomic(join(opts.root, reconcilePath(version)), `${JSON.stringify(built.reconcile, null, 2)}\n`);
    report.written.push(reconcilePath(version));

    if (buildReferenceIds(full, cdSkins).join(',') !== catalog.skins.map((s) => s.id).join(',')) {
      report.errors.push('périmètre différent de l’implémentation de référence T01 (scripts/rules-examples.mjs buildCatalog)');
    }
    // Contrat T01 : même rareté, mêmes familles et mêmes compteurs que la référence, avec la même table.
    const ref = buildReference(full, cdSkins, familyMap);
    const refSkin = new Map(ref.skins.map((s) => [s.skinId, s]));
    const skinDiff = catalog.skins.filter((s) => {
      const r = refSkin.get(s.id);
      return r?.rarityId !== s.rarityId || r.familyIds.join('+') !== s.familyIds.join('+');
    });
    if (skinDiff.length) report.errors.push(`rareté ou familles différentes de la référence T01 : ${skinDiff.slice(0, 20).map((s) => s.id).join(', ')}`);
    const famKey = (f: { id: string; skinCount: number; championCount: number; pinned: boolean; listed: boolean }): string =>
      `${f.id}:${f.skinCount}:${f.championCount}:${f.pinned}:${f.listed}`;
    if (ref.families.map(famKey).join(',') !== catalog.families.map(famKey).join(',')) {
      report.errors.push('compteurs de familles différents de la référence T01 (scripts/rules-examples.mjs)');
    }
    log(`${catalog.champions.length} champions, ${catalog.skins.length} entrées (${stats.chromas} chromas et ${stats.tiers.length} paliers exclus)`);
    log(`${catalog.families.length} familles, ${catalog.families.filter((f) => f.listed).length} proposées, couverture ${(built.coverage.coverage * 100).toFixed(2)} %`);
    phase('build');

    // 4 bis. Images : HEAD de chaque URL générée (gaps G11) --------------------
    const champion = new Map(catalog.champions.map((c) => [c.id, c]));
    interface Job { skinId: number; kind: ImageKind; url: string; standardUrl: string | null }
    const jobs: Job[] = catalog.skins.flatMap((s) => IMAGE_KINDS.map((kind): Job => {
      const c = champion.get(s.championId) as Catalog['champions'][number];
      const overridden = s.imageAlias?.[kind] !== undefined;
      return { skinId: s.id, kind, url: imageUrl(c, s, kind), standardUrl: overridden ? imageUrl(c, { num: s.num }, kind) : null };
    }));
    const urlsToCheck = [...new Set(jobs.flatMap((j) => (j.standardUrl ? [j.url, j.standardUrl] : [j.url])))];
    let done = 0;
    const statusList = await pool(urlsToCheck, concurrency, async (url) => {
      const st = await headStatus(url, net);
      if (++done % 500 === 0) log(`images : ${done}/${urlsToCheck.length}`);
      return st;
    });
    const status = new Map(urlsToCheck.map((u, i) => [u, statusList[i] ?? 0]));
    const failed = jobs.filter((j) => status.get(j.url) !== 200);
    for (const j of failed) {
      report.errors.push(`image ${j.skinId} ${j.kind} → ${status.get(j.url)} ${j.url} : chercher le fichier réel et ajouter un correctif sourcé (imageAlias) à ${OVERRIDES_PATH}, jamais deviner la casse (gaps G11)`);
    }
    const stale = jobs.filter((j) => j.standardUrl !== null && status.get(j.standardUrl) === 200).map((j) => `${j.skinId}:${j.kind}`);
    for (const s of stale) report.warnings.push(`correctif ${s} devenu inutile : l’URL standard répond 200, le retirer de ${OVERRIDES_PATH}`);
    report.images = {
      checked: urlsToCheck.length,
      ok: jobs.length - failed.length,
      overridden: jobs.filter((j) => j.standardUrl !== null).length,
      failed: failed.length,
      staleOverrides: stale,
    };
    phase('images');

    // 5. Validation et comparaison au catalogue publié -------------------------
    const published = await readPublished(opts.root);
    if (published.state === 'invalid') report.errors.push(...published.errors.map((e) => `catalogue publié illisible : ${e}`));
    const prev = published.state === 'ok' ? published : null;
    // Catalogue publié sous un schéma antérieur (ex. v1 avant T06) : comparé par ses IDs, puis remplacé.
    const older = published.state === 'outdated' ? published : null;
    if (older) report.warnings.push(`catalogue publié au schéma ${older.schemaVersion} : remplacé par le schéma ${catalog.schemaVersion}`);
    const prevManifest = prev?.manifest ?? older?.manifest ?? null;
    const validation = validateCatalog(catalog, { previous: prev?.catalog ?? older?.catalog ?? null, fixture: await readFixture(opts.root) });
    report.errors.push(...validation.errors);
    report.warnings.push(...validation.warnings);
    report.diff = validation.diff;
    phase('validate');
    if (report.errors.length) return await finish('failed');

    // 6. Publication (manifeste en dernier) ------------------------------------
    const catalogText = formatRecords(catalog);
    const previous: Manifest['previous'] = !prevManifest
      ? null
      : prevManifest.version === version
        ? prevManifest.previous && { version: prevManifest.previous.version, contentHash: prevManifest.previous.contentHash }
        : { version: prevManifest.version, contentHash: prevManifest.contentHash };
    report.previous = previous;
    if (
      prev?.manifest.version === version
      && prev.manifest.contentHash === catalog.contentHash
      && prev.catalogText === catalogText
      && JSON.stringify(prev.manifest.familiesCoverage) === JSON.stringify(built.coverage)
      && (await readTextOrNull(join(opts.root, catalogFile(version)))) === catalogText
    ) {
      log(`inchangé : ${version} ${catalog.contentHash}`);
      phase('write');
      return await finish('unchanged');
    }
    const manifest: Manifest = {
      schemaVersion: catalog.schemaVersion,
      version,
      cdragonPatch,
      locale,
      syncedAt: now().toISOString(),
      contentHash: catalog.contentHash,
      path: catalogFilePath(catalog.contentHash),
      totals: {
        champions: catalog.champions.length,
        skins: catalog.skins.length,
        bases: stats.bases,
        lines: catalog.families.filter((f) => f.listed).length,
      },
      familiesCoverage: built.coverage,
      previous,
    };
    // Copie canonique par version, puis copie à empreinte (servie `immutable`), puis le manifeste en dernier.
    const hashedFile = `${PUBLIC_DIR}${manifest.path}`;
    await writeAtomic(join(opts.root, catalogFile(version)), catalogText);
    await writeAtomic(join(opts.root, hashedFile), catalogText);
    await writeAtomic(join(opts.root, CURRENT_PATH), `${JSON.stringify(manifest, null, 2)}\n`);
    report.written.push(catalogFile(version), hashedFile, CURRENT_PATH);
    // On garde la copie courante et celle du catalogue précédent (retour arrière T14) ; les autres partent.
    const keep = new Set([manifest.path, ...(previous ? [catalogFilePath(previous.contentHash)] : [])].map((p) => p.slice('/catalog-files/'.length)));
    for (const name of await readdir(join(opts.root, CATALOG_FILES_DIR)).catch(() => [] as string[])) {
      if (!keep.has(name)) await rm(join(opts.root, CATALOG_FILES_DIR, name), { force: true });
    }
    phase('write');
    return await finish('published');
  } catch (err) {
    report.errors.push(message(err));
    return await finish('failed');
  }
}
