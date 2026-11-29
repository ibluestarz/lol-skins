#!/usr/bin/env node
// T14 — `pnpm catalog:rehearsal` : répétition complète de la publication sur un staging local
// (`wrangler dev --env staging`, même configuration Worker et mêmes `_headers` que Cloudflare, sans identifiants).
//
// Copie de travail isolée (dossier temporaire, historique git local) : le dépôt n'est jamais modifié, sauf le
// compte rendu `reports/catalog-rehearsal.md`. Sources réelles (Data Dragon, CommunityDragon), transformées
// par les scénarios de scripts/catalog/scenarios.ts pour rejouer, dans l'ordre :
//
//   0. état de départ : un skin X pas encore sorti                      → publié, déployé
//   1. patch : X arrive sans gamme (gammes en retard)                   → publié, déployé ; X sans famille
//   2. les gammes arrivent                                              → publié (même version), déployé ; X rattaché
//   3. rien de neuf                                                     → inchangé, aucun déploiement (E10 : 2 puis 0)
//   4. jeu invalide (une base manquante)                                → échec ; le staging sert toujours l'état 2 (E7)
//   5. skinlines.json en 503, contenu identique                         → inchangé, pas de bandeau qui clignote (E6)
//   6. retour arrière                                                   → l'état 1 est servi ; empreinte 2 retirée
//   7. passage suivant                                                  → retirée, aucun déploiement
//
// La fixture T01 (reports/rules-examples.json, totaux exacts de 16.23.1) est retirée de la copie : à version égale,
// elle refuserait par construction les états simulés. Toutes les autres validations s'appliquent.
//
// Usage : node scripts/catalog-rehearsal.ts [--port 8787] [--keep] [--e2e] [--out reports/catalog-rehearsal.md]
// Code de sortie : 0 si chaque étape a donné le résultat attendu, 1 sinon.

import { type ChildProcess, execFile, spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { type Catalog, CatalogSchema, ManifestSchema } from '../src/catalog/schema.ts';
import { smoke } from './catalog/pipeline.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name: string): string | undefined => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const PORT = Number(opt('port') ?? 8787);
const URL_ = `http://127.0.0.1:${PORT}`;
const OUT = resolve(ROOT, opt('out') ?? 'reports/catalog-rehearsal.md');
const exec = promisify(execFile);
const t0 = Date.now();
const elapsed = (): string => `${((Date.now() - t0) / 1000).toFixed(0)} s`;

interface Step { n: number; title: string; expected: string; got: string; ok: boolean; detail: string }
const steps: Step[] = [];
const say = (line: string): void => {
  console.error(`[${elapsed()}] ${line}`);
};

const work = await mkdtemp(join(tmpdir(), 'los-rehearsal-'));
const cache = join(work, '.cache');
let server: ChildProcess | null = null;

async function sh(cmd: string, a: string[], env: Record<string, string> = {}): Promise<string> {
  const r = await exec(cmd, a, { cwd: work, env: { ...process.env, ...env }, maxBuffer: 256 * 1024 * 1024 });
  return r.stdout;
}
const git = (...a: string[]): Promise<string> => sh('git', ['-c', 'user.name=rehearsal', '-c', 'user.email=rehearsal@localhost', ...a]);

async function readOutputs(file: string): Promise<Record<string, string>> {
  const text = await readFile(file, 'utf8').catch(() => '');
  return Object.fromEntries(text.split('\n').filter(Boolean).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]));
}

/** Une passe du workflow : `catalog-pipeline.ts plan`, comparée au staging comme à la production. */
async function plan(scenario?: string): Promise<{ outputs: Record<string, string>; code: number; log: string }> {
  const out = join(work, `.out-${Date.now()}`);
  try {
    const r = await exec('node', ['scripts/catalog-pipeline.ts', 'plan', '--cache', cache, '--prod-url', URL_, ...(scenario ? ['--scenario', scenario] : [])], {
      cwd: work, env: { ...process.env, GITHUB_OUTPUT: out, GITHUB_STEP_SUMMARY: '' }, maxBuffer: 64 * 1024 * 1024,
    });
    return { outputs: await readOutputs(out), code: 0, log: r.stderr };
  } catch (err) {
    const e = err as { code?: number; stderr?: string };
    return { outputs: await readOutputs(out), code: e.code ?? 1, log: e.stderr ?? '' };
  }
}

/** Arrête wrangler dev et ses enfants (workerd) : tout le groupe de processus, sinon l'ancien Worker garde le port. */
async function stopServer(): Promise<void> {
  if (!server) return;
  const s = server;
  server = null;
  const group = s.pid;
  if (s.exitCode === null && s.signalCode === null) {
    const exited = new Promise<void>((r) => {
      s.once('exit', () => {
        r();
      });
    });
    if (group) process.kill(-group, 'SIGTERM');
    await Promise.race([exited, new Promise((r) => setTimeout(r, 5000))]);
  }
  if (group) {
    try {
      process.kill(-group, 'SIGKILL');
    } catch {
      // Groupe déjà terminé.
    }
  }
  // Le port doit être libre avant le prochain « déploiement ».
  for (let i = 0; i < 40 && (await fetch(`${URL_}/`).then(() => true, () => false)); i++) await new Promise((r) => setTimeout(r, 250));
}

/** « Déploiement » en staging : build de production, puis (re)démarrage de wrangler dev sur ce build. */
async function deploy(): Promise<void> {
  if (!server && (await fetch(`${URL_}/`).then(() => true, () => false))) throw new Error(`port ${PORT} déjà occupé par un autre serveur`);
  // Binaires appelés directement : `pnpm exec` peut réinstaller, et la copie partage node_modules avec le dépôt.
  await sh(join(work, 'node_modules/.bin/vite'), ['build', '--logLevel', 'error']);
  await stopServer();
  server = spawn(join(work, 'node_modules/.bin/wrangler'), ['dev', '--env', 'staging', '--port', String(PORT), '--ip', '127.0.0.1'], {
    cwd: work, env: { ...process.env, CI: '1', WRANGLER_SEND_METRICS: 'false' }, stdio: 'ignore', detached: true,
  });
  for (let i = 0; i < 60; i++) {
    if (server.exitCode !== null) throw new Error(`wrangler dev s'est arrêté (code ${server.exitCode}) : port ${PORT} occupé ?`);
    const up = await fetch(`${URL_}/`).then((r) => r.ok, () => false);
    if (up) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('wrangler dev ne répond pas');
}

async function served(): Promise<{ hash: string | null; catalog: Catalog | null; ok: boolean; failed: string[] }> {
  const r = await smoke(URL_, null, (u, i) => fetch(u, i));
  return { hash: r.manifest?.contentHash ?? null, catalog: r.catalog, ok: r.ok, failed: r.checks.filter((c) => !c.ok).map((c) => `${c.name} : ${c.detail}`) };
}

/** Premières erreurs de la synchro d'une passe, pour le compte rendu. */
const errorsOf = (log: string): string => log.split('\n').filter((l) => l.startsWith('✘ ')).slice(0, 3).map((l) => l.slice(2, 160)).join(' ; ');

function record(n: number, title: string, expected: string, got: string, ok: boolean, detail = ''): void {
  steps.push({ n, title, expected, got, ok, detail });
  say(`${ok ? '✔' : '✘'} ${n}. ${title} — attendu ${expected}, obtenu ${got}${detail ? ` (${detail})` : ''}`);
}

const short = (h: string | null | undefined): string => (h ? `${h.slice(7, 19)}…` : '—');
let deploys = 0;

try {
  say(`copie de travail : ${work}`);
  await cp(ROOT, work, {
    recursive: true,
    filter: (src) => !/[/\\](node_modules|dist|\.git|playwright-report|test-results|coverage|reports[/\\](perf|recette-visuelle))([/\\]|$)/.test(src.slice(ROOT.length)),
  });
  await symlink(join(ROOT, 'node_modules'), join(work, 'node_modules'), 'dir');
  // La fixture T01 fige les totaux exacts de 16.23.1 (gaps G01) : à version égale, elle refuserait par construction
  // les états simulés (« skin pas encore sorti »). Retirée de la copie seulement ; toutes les autres validations jouent.
  await rm(join(work, 'reports/rules-examples.json'), { force: true });
  await mkdir(cache, { recursive: true });
  await git('init', '-q', '-b', 'main');
  await git('add', '-A');
  await git('commit', '-q', '-m', 'rehearsal: état du dépôt');

  // Skin X : le plus récent des skins rattachés à des familles larges (≥ 8 champions) : le retirer ne fait
  // passer aucune famille attendue sous le seuil (la garde bloquerait l'état de départ).
  const start: Catalog = CatalogSchema.parse(JSON.parse(await readFile(join(work, 'public/catalog', ManifestSchema.parse(JSON.parse(await readFile(join(work, 'public/catalog/current.json'), 'utf8'))).version, 'catalog.json'), 'utf8')));
  const wide = new Set(start.families.filter((f) => f.championCount >= 8).map((f) => f.id));
  const X = [...start.skins].filter((s) => !s.isBase && s.familyIds.length && s.familyIds.every((f) => wide.has(f))).sort((a, b) => b.id - a.id)[0];
  if (!X) throw new Error('aucun skin rattaché à une famille');
  const champ = start.champions.find((c) => c.id === X.championId);
  say(`skin X : ${X.id} ${X.name} (${X.familyIds.join(', ')})`);
  const xIn = (c: Catalog | null) => c?.skins.find((s) => s.id === X.id) ?? null;

  // 0. État de départ
  let p = await plan(`drop-skin:${X.id}`);
  if (p.outputs.action === 'publish') {
    await git('add', '-A');
    await git('commit', '-q', '-m', 'catalog: état de départ');
    await deploy();
  } else await deploy();
  let s = await served();
  record(0, 'État de départ : X pas encore sorti', 'publié, X absent', `${p.outputs.status}, X ${xIn(s.catalog) ? 'présent' : 'absent'}`, p.outputs.status === 'published' && !xIn(s.catalog) && s.ok, [errorsOf(p.log), ...s.failed].filter(Boolean).join(' ; '));

  if (!steps.every((x) => x.ok)) throw new Error('état de départ non publié : répétition arrêtée');

  // 1. Patch : X arrive sans gamme
  p = await plan(`strip-lines:${X.id}`);
  if (p.outputs.action === 'publish') {
    await git('add', '-A');
    await git('commit', '-q', '-m', 'catalog: patch, gammes en retard');
    await deploy();
    deploys++;
  }
  s = await served();
  const hash1 = s.hash;
  record(1, 'Patch : X arrive, sa gamme pas encore', 'publié, déployé, X sans famille', `${p.outputs.status} → ${p.outputs.action}, X familles [${xIn(s.catalog)?.familyIds.join(', ') ?? 'absent'}]`,
    p.outputs.action === 'publish' && xIn(s.catalog)?.familyIds.length === 0 && s.hash === p.outputs.hash && s.ok, [errorsOf(p.log), ...s.failed].filter(Boolean).join(' ; '));

  // 2. Les gammes arrivent
  p = await plan();
  if (p.outputs.action === 'publish') {
    await git('add', '-A');
    await git('commit', '-q', '-m', 'catalog: gammes rattachées');
    await deploy();
    deploys++;
  }
  s = await served();
  const hash2 = s.hash;
  record(2, 'Gammes publiées en retard', 'publié (même version), X rattaché', `${p.outputs.status} → ${p.outputs.action}, X familles [${xIn(s.catalog)?.familyIds.join(', ') ?? 'absent'}]`,
    p.outputs.action === 'publish' && JSON.stringify(xIn(s.catalog)?.familyIds) === JSON.stringify(X.familyIds) && s.catalog?.version === start.version && s.ok, [errorsOf(p.log), ...s.failed].filter(Boolean).join(' ; '));

  if (args.includes('--e2e')) {
    say('E2E @smoke (catalogue réel) contre le staging local…');
    const e2e = await exec('pnpm', ['exec', 'playwright', 'test', '--grep', '@smoke', '--project', 'desktop-1440', '--reporter', 'line'], {
      cwd: ROOT, env: { ...process.env, E2E_BASE_URL: URL_, E2E_CATALOG: 'live' }, maxBuffer: 64 * 1024 * 1024,
    }).then((r) => ({ ok: true, out: r.stdout }), (err: unknown) => ({ ok: false, out: (err as { stdout?: string }).stdout ?? '' }));
    const passed = /(\d+) passed/.exec(e2e.out)?.[1] ?? '0';
    record(2, 'E2E @smoke contre le staging (catalogue réel)', 'tous verts', `${passed} verts${e2e.ok ? '' : ', échecs'}`, e2e.ok, e2e.ok ? '' : e2e.out.split('\n').slice(-15).join(' '));
  }

  // 3. Rien de neuf
  p = await plan();
  if (p.outputs.action === 'publish') deploys++;
  record(3, 'Passage sans changement', 'inchangé, aucun déploiement (E10 : 2 puis 0)', `${p.outputs.status} → ${p.outputs.action}, ${deploys} déploiements`,
    p.outputs.status === 'unchanged' && p.outputs.action === 'none' && deploys === 2, /images : \d+/.test(p.log) ? 'images interrogées' : 'aucune image interrogée');

  // 4. Jeu invalide
  p = await plan(`drop-base:${champ?.alias ?? 'Swain'}`);
  s = await served();
  const tree = (await git('status', '--porcelain', '--', 'public')).trim();
  record(4, `Jeu invalide (base de ${champ?.name ?? '?'} absente)`, 'échec, rien d’écrit, staging inchangé (E7)', `${p.outputs.status} → ${p.outputs.action} (code ${p.code}), staging ${short(s.hash)}`,
    p.outputs.action === 'fail' && p.code === 1 && s.hash === hash2 && tree === '', errorsOf(p.log));

  // 5. skinlines.json en 503
  p = await plan('skinlines-503');
  const m5 = ManifestSchema.parse(JSON.parse(await readFile(join(work, 'public/catalog/current.json'), 'utf8')));
  record(5, 'skinlines.json en 503, contenu identique', 'inchangé, noms vérifiés gardés (E6)', `${p.outputs.status} → ${p.outputs.action}, namesVerified ${String(m5.familiesCoverage.namesVerified)}`,
    p.outputs.status === 'unchanged' && m5.familiesCoverage.namesVerified);

  // 6. Retour arrière
  await exec('node', ['scripts/catalog-pipeline.ts', 'rollback', '--reason', 'répétition T14'], { cwd: work, env: { ...process.env, GITHUB_OUTPUT: '', GITHUB_STEP_SUMMARY: '' } });
  await exec('node', ['scripts/validate-catalog.ts'], { cwd: work });
  await git('add', '-A');
  await git('commit', '-q', '-m', 'revert(catalog): retour arrière');
  await deploy();
  s = await served();
  const rejected = JSON.parse(await readFile(join(work, 'data/catalog-rejected.json'), 'utf8')) as { entries: { contentHash: string }[] };
  record(6, 'Retour arrière (rollback=true)', 'état 1 servi, empreinte 2 retirée', `staging ${short(s.hash)} (état 1 ${short(hash1)}), retirées ${rejected.entries.map((e) => short(e.contentHash)).join(', ')}`,
    s.hash === hash1 && rejected.entries.some((e) => e.contentHash === hash2) && s.ok, s.failed.join(' ; '));

  // 7. Passage suivant
  p = await plan();
  s = await served();
  record(7, 'Passage suivant le retour arrière', 'retirée, aucun déploiement', `${p.outputs.status} → ${p.outputs.action}, staging ${short(s.hash)}`,
    p.outputs.status === 'rejected' && p.outputs.action === 'none' && s.hash === hash1);
} catch (err) {
  record(-1, 'Erreur', '—', err instanceof Error ? err.message : String(err), false);
} finally {
  await stopServer();
  if (!args.includes('--keep')) await rm(work, { recursive: true, force: true });
}

const ok = steps.length > 0 && steps.every((s) => s.ok);
const md = [
  '# Répétition de la publication du catalogue (T14)',
  '',
  `Généré par \`pnpm catalog:rehearsal\` le ${new Date().toISOString().slice(0, 10)}, en ${elapsed()}. Sources réelles (Data Dragon, CommunityDragon), transformées par \`scripts/catalog/scenarios.ts\` ; staging = \`wrangler dev --env staging\` (configuration Worker et \`_headers\` de Cloudflare) dans une copie isolée du dépôt, avec un historique git local pour le retour arrière. Chaque déploiement = build de production + redémarrage du Worker ; chaque contrôle = \`smoke\` (manifeste, catalogue, empreinte recalculée, pages, cache, noindex).`,
  '',
  `Verdict : **${ok ? '✔ toutes les étapes conformes' : '✘ écart'}**`,
  '',
  '| # | Étape | Attendu | Obtenu | ✔ |',
  '|---:|---|---|---|---|',
  ...steps.map((s) => `| ${s.n} | ${s.title} | ${s.expected} | ${s.got.replace(/\|/g, '\\|')}${s.detail ? ` — ${s.detail.replace(/\|/g, '\\|')}` : ''} | ${s.ok ? '✔' : '✘'} |`),
  '',
].join('\n');
await writeFile(OUT, md);
console.error(`\n${md}`);
process.exit(ok ? 0 : 1);
