// T05/T06 — Synchronisation : Data Dragon (version figée) + CommunityDragon (rareté, familles)
// → public/catalog/{version}/catalog.json, public/catalog/current.json, reports/sync-{version}.json
// et reports/reconcile-{version}.json.
//
// Publication atomique : rien n'est écrit dans public/catalog/ tant que la construction,
// la validation, la garde des familles et les images (HEAD de chaque URL) ne sont pas vertes.
// Le manifeste est écrit en dernier, par renommage. Un échec laisse le catalogue publié intact.
//
// T14 : la comparaison au catalogue publié précède les images. Un passage sans changement
// (cas courant, quatre fois par jour) s'arrête avant les 4 300 HEAD. Une empreinte retirée
// par un retour arrière (data/catalog-rejected.json) n'est jamais republiée.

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
import { TargetFamiliesSchema, checkFamilies } from './families-check.ts';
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
  REJECTED_PATH,
  TARGET_FAMILIES_PATH,
  readFixture,
  readPublished,
  readRejected,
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
  /**
   * Transformation des sources après lecture (et après le cache, qui reste intact) : scénarios de
   * répétition T14 (`scripts/catalog/scenarios.ts`). Lever une erreur simule une source indisponible.
   */
  transformSource?: ((name: SourceName, json: unknown) => unknown) | undefined;
}

export type SourceName = 'championFull' | 'champion' | 'cdSkins' | 'cdSkinlines';

/** `rejected` (T14) : l'empreinte construite a été retirée par un retour arrière ; rien n'est écrit. */
export type SyncStatus = 'published' | 'unchanged' | 'rejected' | 'failed';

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

  const loadJson = async (name: SourceName, url: string, version: string): Promise<unknown> => {
    const file = opts.cacheDir ? join(opts.cacheDir, `${name}-${version}.json`) : null;
    let json: unknown;
    const cached = file ? await readTextOrNull(file) : null;
    if (cached !== null) json = JSON.parse(cached) as unknown;
    else {
      json = await getJson(url, net);
      if (file) await writeAtomic(file, JSON.stringify(json));
    }
    return opts.transformSource ? opts.transformSource(name, json) : json;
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
    log(`${catalog.champions.length} champions, ${catalog.skins.length} entrées (${stats.chromas} chromas exclus, ${stats.tiers.length} paliers retenus comme entrées)`);
    log(`${catalog.families.length} familles, ${catalog.families.filter((f) => f.listed).length} proposées, couverture ${(built.coverage.coverage * 100).toFixed(2)} %`);
    phase('build');

    // 4. Validation, garde des familles et comparaison au catalogue publié -----
    const published = await readPublished(opts.root);
    if (published.state === 'invalid') report.errors.push(...published.errors.map((e) => `catalogue publié illisible : ${e}`));
    const prev = published.state === 'ok' ? published : null;
    // Catalogue publié sous un schéma antérieur (ex. v1 avant T06) : comparé par ses IDs, puis remplacé.
    const older = published.state === 'outdated' ? published : null;
    if (older) report.warnings.push(`catalogue publié au schéma ${older.schemaVersion} : remplacé par le schéma ${catalog.schemaVersion}`);
    const validation = validateCatalog(catalog, { previous: prev?.catalog ?? older?.catalog ?? null, fixture: await readFixture(opts.root) });
    report.errors.push(...validation.errors);
    report.warnings.push(...validation.warnings);
    report.diff = validation.diff;

    // Garde T14 : une famille attendue qui disparaît ou passe sous le seuil bloque la publication.
    // Une famille qui franchit le seuil (« extra ») est publiée et proposée par PR à la liste cible.
    const targetText = await readTextOrNull(join(opts.root, TARGET_FAMILIES_PATH));
    if (targetText !== null) {
      const check = checkFamilies(catalog, TargetFamiliesSchema.parse(JSON.parse(targetText)));
      for (const g of check.gaps.filter((x) => !x.documented)) {
        if (g.kind === 'extra') report.warnings.push(`famille « ${g.name} » proposée (${g.family?.championCount ?? '?'} champions) mais absente de ${TARGET_FAMILIES_PATH} : à ajouter par PR`);
        else report.errors.push(`famille attendue « ${g.name} » ${g.kind === 'missing' ? 'absente du catalogue' : `sous le seuil (${g.family?.championCount ?? '?'} champions)`} : publication bloquée (${TARGET_FAMILIES_PATH})`);
      }
    }
    phase('validate');

    const catalogText = formatRecords(catalog);
    const sameContent = prev?.manifest.version === version
      && prev.manifest.contentHash === catalog.contentHash
      && prev.catalogText === catalogText
      && (await readTextOrNull(join(opts.root, catalogFile(version)))) === catalogText;
    if (!report.errors.length && sameContent) {
      // skinlines.json indisponible mais contenu identique : on garde l'état vérifié publié, sans bandeau de repli.
      const coverageSame = JSON.stringify(prev.manifest.familiesCoverage) === JSON.stringify(built.coverage);
      if (coverageSame || !built.coverage.namesVerified) {
        if (!coverageSame) report.warnings.push('skinlines.json indisponible, contenu inchangé : le catalogue publié (noms vérifiés) est gardé');
        log(`inchangé : ${version} ${catalog.contentHash}`);
        return await finish('unchanged');
      }
    }
    const rejected = await readRejected(opts.root);
    const rejection = rejected.entries.find((e) => e.contentHash === catalog.contentHash);
    if (!report.errors.length && rejection && !sameContent) {
      report.warnings.push(`empreinte ${catalog.contentHash} retirée le ${rejection.rejectedAt} (${rejection.reason}) : non republiée (${REJECTED_PATH})`);
      log(`retirée : ${version} ${catalog.contentHash}`);
      return await finish('rejected');
    }

    // 5. Images : HEAD de chaque URL générée (gaps G11) -----------------------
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

    if (report.errors.length) return await finish('failed');

    // 6. Publication (manifeste en dernier) ------------------------------------
    // `previous` = le catalogue servi juste avant celui-ci, même à version égale (enrichissement tardif) :
    // c'est la cible du retour arrière T14. Un catalogue d'un schéma antérieur n'est pas servable : on garde sa chaîne.
    const previous: Manifest['previous'] = prev
      ? { version: prev.manifest.version, contentHash: prev.manifest.contentHash }
      : !older
        ? null
        : older.manifest.version === version
          ? older.manifest.previous && { version: older.manifest.previous.version, contentHash: older.manifest.previous.contentHash }
          : { version: older.manifest.version, contentHash: older.manifest.contentHash };
    report.previous = previous;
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
