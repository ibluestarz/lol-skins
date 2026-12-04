// T14 — Publication automatique : décision de déploiement, contrôle d'un site servi (staging ou production),
// attente du déploiement, et retour arrière par l'historique git.
// Les fonctions réseau reçoivent leur `fetch` ; le retour arrière reçoit son `git` : tout se teste sans réseau.

import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { CollectiblesFileSchema, type CollectiblesManifest, CollectiblesManifestSchema, ReleasesFileSchema } from '../../src/catalog/collectibles.ts';
import { type Catalog, CatalogSchema, type Manifest, ManifestSchema } from '../../src/catalog/schema.ts';
import { catalogHash, sha256 } from './canonical-json.ts';
import type { FetchLike } from './net.ts';
import { CATALOG_FILES_DIR, CURRENT_PATH, REJECTED_PATH, type Rejected, readRejected } from './published.ts';
import type { SyncStatus } from './sync.ts';

// ------------------------------------------------------------------ décision

/**
 * - `publish` : un nouveau catalogue est construit, validé et écrit : le commiter sur main (déploiement).
 * - `catch-up` : rien de neuf, mais la production ne sert pas le catalogue de main depuis plus de `graceMs`.
 * - `none` : rien à faire (y compris une empreinte retirée par un retour arrière).
 * - `fail` : synchro invalide, le catalogue en ligne reste servi.
 */
export type Action = 'publish' | 'catch-up' | 'none' | 'fail';

export interface DecideInput {
  status: SyncStatus;
  /** Empreinte servie en production (`null` : inconnue, production injoignable ou non configurée). */
  prodHash: string | null;
  /** Empreinte du catalogue de main après la synchro. */
  repoHash: string | null;
  /** Date du dernier commit qui a touché `current.json` sur main (ms). */
  repoCommittedAt: number | null;
  now: number;
  /** Délai laissé au déploiement Workers Builds avant de parler de retard (défaut 30 min). */
  graceMs?: number;
}

export interface Decision {
  action: Action;
  reason: string;
}

export const CATCH_UP_GRACE_MS = 30 * 60_000;

export function decide(i: DecideInput): Decision {
  if (i.status === 'failed') return { action: 'fail', reason: 'synchro invalide : rien n’est publié, le catalogue en ligne reste servi' };
  if (i.status === 'published') return { action: 'publish', reason: 'nouveau catalogue validé' };
  const why = i.status === 'rejected' ? 'empreinte retirée par un retour arrière' : 'catalogue inchangé';
  if (i.prodHash === null || i.repoHash === null) return { action: 'none', reason: `${why} ; production non comparée` };
  if (i.prodHash === i.repoHash) return { action: 'none', reason: `${why} ; la production sert déjà ${i.repoHash}` };
  const age = i.repoCommittedAt === null ? Number.POSITIVE_INFINITY : i.now - i.repoCommittedAt;
  if (age < (i.graceMs ?? CATCH_UP_GRACE_MS)) return { action: 'none', reason: `${why} ; déploiement de main en cours (${Math.round(age / 60_000)} min)` };
  return { action: 'catch-up', reason: `la production sert ${i.prodHash}, main publie ${i.repoHash}` };
}

// ------------------------------------------------------------------ site servi

const base = (url: string): string => url.replace(/\/+$/, '');

async function getText(fetch: FetchLike, url: string): Promise<{ status: number; text: string; headers: Headers }> {
  const res = await fetch(url, { headers: { accept: 'application/json, text/html', 'cache-control': 'no-cache' }, signal: AbortSignal.timeout(30_000) });
  return { status: res.status, text: await res.text(), headers: res.headers };
}

/** `current.json` servi par `siteUrl`, ou `null` (injoignable, non JSON, schéma invalide). */
export async function readRemoteManifest(siteUrl: string, fetch: FetchLike): Promise<Manifest | null> {
  try {
    const r = await getText(fetch, `${base(siteUrl)}/catalog/current.json?t=${Date.now()}`);
    if (r.status !== 200) return null;
    const m = ManifestSchema.safeParse(JSON.parse(r.text));
    return m.success ? m.data : null;
  } catch {
    return null;
  }
}

export interface SmokeResult {
  ok: boolean;
  checks: { name: string; ok: boolean; detail: string }[];
  manifest: Manifest | null;
  catalog: Catalog | null;
}

/**
 * Contrôle d'un site servi : manifeste et catalogue valides, empreinte attendue recalculée,
 * accueil et route client servis, en-têtes de cache et `noindex` (docs/policy.md §1).
 */
export async function smoke(siteUrl: string, expectedHash: string | null, fetch: FetchLike): Promise<SmokeResult> {
  const url = base(siteUrl);
  const checks: SmokeResult['checks'] = [];
  const check = (name: string, ok: boolean, detail: string): boolean => {
    checks.push({ name, ok, detail });
    return ok;
  };
  let manifest: Manifest | null = null;
  let catalog: Catalog | null = null;
  try {
    const m = await getText(fetch, `${url}/catalog/current.json?t=${Date.now()}`);
    const parsed = m.status === 200 ? ManifestSchema.safeParse(JSON.parse(m.text)) : null;
    if (check('current.json', parsed?.success === true, `HTTP ${m.status}${parsed && !parsed.success ? ', schéma invalide' : ''}`) && parsed?.success) {
      manifest = parsed.data;
      check('cache current.json', (m.headers.get('cache-control') ?? '').includes('must-revalidate'), m.headers.get('cache-control') ?? 'absent');
      if (expectedHash) check('empreinte servie', manifest.contentHash === expectedHash, `${manifest.contentHash} (attendu ${expectedHash})`);
      const c = await getText(fetch, `${url}${manifest.path}`);
      const cp = c.status === 200 ? CatalogSchema.safeParse(JSON.parse(c.text)) : null;
      if (check('catalogue', cp?.success === true, `${manifest.path} HTTP ${c.status}`) && cp?.success) {
        catalog = cp.data;
        const { contentHash, ...rest } = catalog;
        check('empreinte du catalogue', catalogHash(rest) === contentHash && contentHash === manifest.contentHash, contentHash);
        check('totaux', catalog.skins.length === manifest.totals.skins && catalog.champions.length === manifest.totals.champions, `${catalog.champions.length} champions, ${catalog.skins.length} entrées`);
        check('cache catalogue', (c.headers.get('cache-control') ?? '').includes('immutable'), c.headers.get('cache-control') ?? 'absent');
      }
    }
    for (const path of ['/', '/edit/full']) {
      const p = await getText(fetch, `${url}${path}`);
      check(`page ${path}`, p.status === 200 && p.text.includes('id="root"'), `HTTP ${p.status}`);
      if (path === '/') check('noindex', (p.headers.get('x-robots-tag') ?? '').includes('noindex'), p.headers.get('x-robots-tag') ?? 'absent');
    }
    // T15 : une adresse inconnue reçoit la page de l'application avec un vrai statut 404 (worker/index.ts).
    const missing = await getText(fetch, `${url}/this-page-does-not-exist`);
    check('adresse inconnue → 404', missing.status === 404, `HTTP ${missing.status}`);
  } catch (err) {
    check('réseau', false, err instanceof Error ? err.message : String(err));
  }
  return { ok: checks.every((c) => c.ok), checks, manifest, catalog };
}

/** Attend que `siteUrl` serve `expectedHash` (déploiement Workers Builds après le push), puis le contrôle. */
export async function waitForHash(
  siteUrl: string,
  expectedHash: string,
  fetch: FetchLike,
  opts: { timeoutMs?: number; intervalMs?: number; sleep?: (ms: number) => Promise<void>; now?: () => number; log?: (line: string) => void } = {},
): Promise<SmokeResult> {
  const now = opts.now ?? Date.now;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const deadline = now() + (opts.timeoutMs ?? 10 * 60_000);
  for (;;) {
    const m = await readRemoteManifest(siteUrl, fetch);
    if (m?.contentHash === expectedHash) return smoke(siteUrl, expectedHash, fetch);
    if (now() >= deadline) {
      const r = await smoke(siteUrl, expectedHash, fetch);
      r.checks.unshift({ name: 'déploiement', ok: false, detail: `${expectedHash} toujours pas servi (sert ${m?.contentHash ?? 'rien de lisible'})` });
      return { ...r, ok: false };
    }
    opts.log?.(`en attente de ${expectedHash.slice(0, 19)}… (sert ${m?.contentHash.slice(0, 19) ?? '—'}…)`);
    await sleep(opts.intervalMs ?? 15_000);
  }
}

/**
 * T19 — Emotes, icônes et dates servies par `siteUrl` : manifeste attendu, puis chaque fichier (schéma, empreinte,
 * cache). Avec `timeoutMs`, attend que le site serve `expected` (publication sans nouveau catalogue de skins).
 */
export async function smokeCollectibles(
  siteUrl: string,
  expected: CollectiblesManifest | null,
  fetch: FetchLike,
  opts: { timeoutMs?: number; intervalMs?: number; sleep?: (ms: number) => Promise<void>; now?: () => number } = {},
): Promise<SmokeResult['checks']> {
  const url = base(siteUrl);
  const now = opts.now ?? Date.now;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const deadline = now() + (opts.timeoutMs ?? 0);
  const checks: SmokeResult['checks'] = [];
  for (;;) {
    let manifest: CollectiblesManifest | null = null;
    let detail = '';
    try {
      const m = await getText(fetch, `${url}/collectibles/current.json?t=${Date.now()}`);
      detail = `HTTP ${m.status}`;
      if (m.status === 200) manifest = CollectiblesManifestSchema.parse(JSON.parse(m.text));
    } catch (err) {
      detail = err instanceof Error ? err.message.slice(0, 120) : String(err);
    }
    const ok = manifest !== null && (expected === null || JSON.stringify(manifest) === JSON.stringify(expected));
    if (!ok && now() < deadline) {
      await sleep(opts.intervalMs ?? 15_000);
      continue;
    }
    checks.push({ name: 'emotes et icônes', ok, detail: manifest && !ok ? 'version attendue pas encore servie' : detail });
    if (!manifest) return checks;
    const files = [['emote', CollectiblesFileSchema], ['icon', CollectiblesFileSchema], ['item', CollectiblesFileSchema], ['releases', ReleasesFileSchema]] as const;
    for (const [name, schema] of files) {
      const ref = manifest[name];
      if (!ref) continue; // objets : absents des manifestes d'avant T22
      try {
        const f = await getText(fetch, `${url}${ref.path}`);
        const valid = f.status === 200 && schema.safeParse(JSON.parse(f.text)).success && sha256(f.text) === ref.contentHash;
        const cached = (f.headers.get('cache-control') ?? '').includes('immutable');
        checks.push({ name: `fichier ${name}`, ok: valid && cached, detail: `${ref.path} HTTP ${f.status}${cached ? '' : ', cache non immuable'}` });
      } catch (err) {
        checks.push({ name: `fichier ${name}`, ok: false, detail: err instanceof Error ? err.message.slice(0, 120) : String(err) });
      }
    }
    return checks;
  }
}

export function renderSmoke(title: string, r: SmokeResult): string {
  return [`### ${r.ok ? '✔' : '✘'} ${title}`, '', '| Contrôle | Résultat | Détail |', '|---|---|---|',
    ...r.checks.map((c) => `| ${c.name} | ${c.ok ? '✔' : '✘'} | ${c.detail.replace(/\|/g, '\\|')} |`), ''].join('\n');
}

// ------------------------------------------------------------------ retour arrière

/** Accès à git, injecté (tests) : `run(args)` renvoie la sortie standard. */
export interface Git {
  run(args: string[]): Promise<string>;
}

export interface RollbackResult {
  from: { version: string; contentHash: string };
  to: { version: string; contentHash: string };
  commit: string;
  rejected: Rejected;
}

/**
 * Retour arrière : remet `public/catalog/` et `public/catalog-files/` dans l'état du commit qui publiait
 * `previous`, et inscrit l'empreinte retirée dans data/catalog-rejected.json (la synchro ne la republiera pas).
 * Le précédent n'est jamais reconstruit : c'est l'octet près ce qui était servi (copie à empreinte comprise).
 */
export async function rollbackCatalog(root: string, git: Git, opts: { reason: string; today: string }): Promise<RollbackResult> {
  const current = ManifestSchema.parse(JSON.parse(await readFile(join(root, CURRENT_PATH), 'utf8')));
  const target = current.previous;
  if (!target) throw new Error('retour arrière impossible : current.json n’a pas de previous');
  // Dépôt sans commit : aucun historique, donc aucune cible.
  const log = await git.run(['log', '--format=%H', '--', CURRENT_PATH]).catch(() => '');
  let commit: string | null = null;
  for (const sha of log.split('\n').map((l) => l.trim()).filter(Boolean)) {
    let text: string;
    try {
      text = await git.run(['show', `${sha}:${CURRENT_PATH}`]);
    } catch {
      continue;
    }
    const m = ManifestSchema.safeParse(JSON.parse(text));
    if (m.success && m.data.contentHash === target.contentHash) {
      commit = sha;
      break;
    }
  }
  if (!commit) throw new Error(`retour arrière impossible : aucun commit ne publie ${target.contentHash} (historique git complet requis : fetch-depth 0)`);
  // Fichiers de l'état visé, lus tels quels dans les objets git (`git show <commit>:<chemin>` n'applique ni
  // conversion de fin de ligne ni filtre) : l'octet près, quelle que soit la configuration git de la machine.
  // Les copies à empreinte apparues depuis (catalogue retiré) partent ; les catalogues par version restent archivés.
  const files = (await git.run(['ls-tree', '-r', '--name-only', commit, '--', 'public/catalog', CATALOG_FILES_DIR]))
    .split('\n').map((l) => l.trim()).filter(Boolean);
  const keep = new Set(files.filter((f) => f.startsWith(`${CATALOG_FILES_DIR}/`)).map((f) => f.slice(CATALOG_FILES_DIR.length + 1)));
  for (const name of await readdir(join(root, CATALOG_FILES_DIR)).catch(() => [] as string[])) {
    if (!keep.has(name)) await rm(join(root, CATALOG_FILES_DIR, name), { force: true });
  }
  for (const f of files) {
    await mkdir(dirname(join(root, f)), { recursive: true });
    await writeFile(join(root, f), await git.run(['show', `${commit}:${f}`]));
  }
  const rejected = await readRejected(root);
  if (!rejected.entries.some((e) => e.contentHash === current.contentHash)) {
    rejected.entries.push({ contentHash: current.contentHash, version: current.version, rejectedAt: opts.today, reason: opts.reason });
  }
  const text = await readFile(join(root, REJECTED_PATH), 'utf8').catch(() => null);
  const comment = text ? (JSON.parse(text) as { $comment?: string }).$comment : undefined;
  await mkdir(dirname(join(root, REJECTED_PATH)), { recursive: true });
  await writeFile(join(root, REJECTED_PATH), `${JSON.stringify({ ...(comment ? { $comment: comment } : {}), entries: rejected.entries }, null, 2)}\n`);
  return { from: { version: current.version, contentHash: current.contentHash }, to: target, commit, rejected };
}
