// T05 — Synchronisation : Data Dragon (version figée) → public/catalog/{version}/catalog.json,
// public/catalog/current.json et reports/sync-{version}.json.
//
// Publication atomique : rien n'est écrit dans public/catalog/ tant que la construction,
// les images (HEAD de chaque URL) et la validation ne sont pas vertes. Le manifeste est
// écrit en dernier, par renommage. Un échec laisse le catalogue publié intact.

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { imageUrl } from '../../src/catalog/images.ts';
import {
  type Catalog,
  IMAGE_KINDS,
  type ImageKind,
  type Manifest,
  OverridesSchema,
  catalogPath,
} from '../../src/catalog/schema.ts';
import { buildCatalog, VersionsSchema } from './build.ts';
import type { BuildStats } from './build.ts';
import { formatRecords } from './canonical-json.ts';
import { type FetchLike, type NetOptions, getJson, headStatus, pool } from './net.ts';
import { CURRENT_PATH, OVERRIDES_PATH, catalogFile, readFixture, readPublished, readTextOrNull, reportPath } from './published.ts';
// Contrat T01 : la synchro doit retenir exactement les mêmes entrées que l'implémentation de référence.
import { buildReferenceIds } from './reference.ts';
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

export const sourceUrls = (version: string, locale: string): Record<'championFull' | 'champion' | 'cdSkins', string> => ({
  championFull: `${DDRAGON}/cdn/${version}/data/${locale}/championFull.json`,
  champion: `${DDRAGON}/cdn/${version}/data/${locale}/champion.json`,
  cdSkins: `${CDRAGON}/${cdragonPatchOf(version)}/plugins/rcp-be-lol-game-data/global/default/v1/skins.json`,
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
    const [full, index, cdSkins] = await Promise.all([
      loadJson('championFull', urls.championFull, version),
      loadJson('champion', urls.champion, version),
      loadJson('cdSkins', urls.cdSkins, cdragonPatch).catch((err: unknown) => {
        throw new Error(`CommunityDragon ${cdragonPatch} indisponible (gaps G09 : jamais « latest ») — ${message(err)}`);
      }),
    ]);
    const overrides = OverridesSchema.parse(JSON.parse(await readFile(join(opts.root, OVERRIDES_PATH), 'utf8')));
    phase('fetch');

    // 3–4. Construction ---------------------------------------------------------
    const built = buildCatalog({ version, cdragonPatch, locale, full, index, cdSkins, overrides });
    const { catalog, stats } = built;
    report.errors.push(...built.errors);
    report.contentHash = catalog.contentHash;
    report.totals = { ...stats, champions: catalog.champions.length, nonBase: catalog.skins.length - stats.bases };

    if (buildReferenceIds(full, cdSkins).join(',') !== catalog.skins.map((s) => s.id).join(',')) {
      report.errors.push('périmètre différent de l’implémentation de référence T01 (scripts/rules-examples.mjs buildCatalog)');
    }
    log(`${catalog.champions.length} champions, ${catalog.skins.length} entrées (${stats.chromas} chromas et ${stats.tiers.length} paliers exclus)`);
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
    const validation = validateCatalog(catalog, { previous: prev?.catalog ?? null, fixture: await readFixture(opts.root) });
    report.errors.push(...validation.errors);
    report.warnings.push(...validation.warnings);
    report.diff = validation.diff;
    phase('validate');
    if (report.errors.length) return await finish('failed');

    // 6. Publication (manifeste en dernier) ------------------------------------
    const catalogText = formatRecords(catalog);
    const previous: Manifest['previous'] = !prev
      ? null
      : prev.manifest.version === version
        ? prev.manifest.previous
        : { version: prev.manifest.version, contentHash: prev.manifest.contentHash };
    report.previous = previous;
    if (prev?.manifest.version === version && prev.manifest.contentHash === catalog.contentHash && prev.catalogText === catalogText) {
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
      path: catalogPath(version),
      totals: { champions: catalog.champions.length, skins: catalog.skins.length, bases: stats.bases },
      previous,
    };
    await writeAtomic(join(opts.root, catalogFile(version)), catalogText);
    await writeAtomic(join(opts.root, CURRENT_PATH), `${JSON.stringify(manifest, null, 2)}\n`);
    report.written.push(catalogFile(version), CURRENT_PATH);
    phase('write');
    return await finish('published');
  } catch (err) {
    report.errors.push(message(err));
    return await finish('failed');
  }
}
