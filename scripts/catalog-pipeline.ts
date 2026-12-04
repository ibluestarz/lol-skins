#!/usr/bin/env node
// T14 — `pnpm catalog:pipeline <commande>` : étapes du workflow .github/workflows/catalog.yml (docs/catalogue.md §9).
//
//   plan              synchronise, compare à la production, décide (publish | catch-up | none | fail)
//                     [--prod-url URL] [--cache DIR] [--scenario SPEC] [--summary-out FILE]
//   smoke             contrôle un site servi [--url URL] [--hash H | --expect-repo] [--wait SECONDES]
//   rollback          rebascule le catalogue vers `previous` (historique git), inscrit l'empreinte retirée
//                     --reason TEXTE
//   propose-families  lignes inconnues et familles au seuil → family-map.json, target-families.json, catalogue
//                     [--cache DIR] [--body-out FILE]
//
// Sorties pour GitHub Actions : GITHUB_OUTPUT (clé=valeur) et GITHUB_STEP_SUMMARY (Markdown), si définis.
// Code de sortie : 0 si l'étape a réussi, 1 sinon, 2 pour un usage invalide.

import { execFile } from 'node:child_process';
import { appendFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { type CollectiblesResult, syncCollectibles, validateCollectibles } from './catalog/collectibles.ts';
import { FamilyMapSchema, type ReconcileReport } from './catalog/families.ts';
import { TargetFamiliesSchema } from './catalog/families-check.ts';
import { getJson } from './catalog/net.ts';
import { decide, readRemoteManifest, renderSmoke, rollbackCatalog, smoke, smokeCollectibles, waitForHash } from './catalog/pipeline.ts';
import { addTargets, proposeFamilies, renderProposals } from './catalog/proposals.ts';
import {
  FAMILIES_DIFF_PATH,
  FAMILY_MAP_PATH,
  TARGET_FAMILIES_PATH,
  checkPublishedFamilies,
  readPublished,
  readTextOrNull,
  reconcilePath,
} from './catalog/published.ts';
import { parseScenarios, scenarioTransform } from './catalog/scenarios.ts';
import { type SyncResult, sourceUrls, syncCatalog } from './catalog/sync.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [command, ...args] = process.argv.slice(2);
const opt = (name: string): string | undefined => {
  const i = args.indexOf(`--${name}`);
  const v = i >= 0 ? args[i + 1] : undefined;
  return v && !v.startsWith('--') ? v : undefined;
};
const flag = (name: string): boolean => args.includes(`--${name}`);
const log = (line: string): void => {
  console.error(`· ${line}`);
};
const exec = promisify(execFile);
const git = { run: async (a: string[]): Promise<string> => (await exec('git', a, { cwd: ROOT, maxBuffer: 64 * 1024 * 1024 })).stdout };

async function output(values: Record<string, string | number | boolean>): Promise<void> {
  const file = process.env.GITHUB_OUTPUT;
  const lines = Object.entries(values).map(([k, v]) => `${k}=${String(v)}`);
  for (const l of lines) console.error(`→ ${l}`);
  if (file) await appendFile(file, `${lines.join('\n')}\n`);
}
async function summary(markdown: string, out?: string): Promise<void> {
  if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
  if (out) {
    await mkdir(dirname(resolve(out)), { recursive: true });
    await writeFile(resolve(out), `${markdown}\n`);
  }
}
const today = (): string => new Date().toISOString().slice(0, 10);

async function runSync(cache: string | undefined, scenario: string | undefined): Promise<SyncResult> {
  const transform = scenarioTransform(parseScenarios(scenario));
  const result = await syncCatalog({
    root: ROOT,
    fetch: (url, init) => fetch(url, init),
    cacheDir: cache ? resolve(cache) : null,
    log,
    ...(transform ? { transformSource: transform } : {}),
  });
  for (const w of result.report.warnings) console.error(`⚠ ${w}`);
  for (const e of result.report.errors) console.error(`✘ ${e}`);
  return result;
}

const list = (items: readonly string[], max = 30): string =>
  items.length ? [...items.slice(0, max).map((i) => `- ${i}`), ...(items.length > max ? [`- … ${items.length - max} de plus`] : [])].join('\n') : '_aucun_';

async function plan(): Promise<number> {
  const prodUrl = opt('prod-url');
  const result = await runSync(opt('cache'), opt('scenario'));
  const { report } = result;
  const published = await readPublished(ROOT);
  const repo = published.state === 'ok' ? published.manifest : null;
  // T19 : emotes, icônes et dates, une fois le catalogue connu. Un échec ici ne bloque jamais les skins.
  let extras: CollectiblesResult | null = null;
  if (result.status !== 'failed' && published.state === 'ok') {
    extras = await syncCollectibles({ root: ROOT, fetch: (u, i) => fetch(u, i), catalog: published.catalog, log });
    for (const w of extras.warnings) console.error(`⚠ ${w}`);
  }
  const prod = prodUrl ? await readRemoteManifest(prodUrl, (u, i) => fetch(u, i)) : null;
  if (prodUrl && !prod) console.error(`⚠ production ${prodUrl} : current.json illisible, comparaison impossible`);
  const committed = (await git.run(['log', '-1', '--format=%ct', '--', 'public/catalog/current.json']).catch(() => '')).trim();
  const skins = decide({
    status: result.status,
    prodHash: prod?.contentHash ?? null,
    repoHash: repo?.contentHash ?? null,
    repoCommittedAt: committed ? Number(committed) * 1000 : null,
    now: Date.now(),
  });
  const decision = extras?.status === 'published' && skins.action !== 'fail' && skins.action !== 'publish'
    ? { action: 'publish' as const, reason: 'emotes, icônes ou dates de sortie mises à jour' }
    : skins;
  const reconcileText = report.version ? await readTextOrNull(join(ROOT, reconcilePath(report.version))) : null;
  const unknown = reconcileText ? (JSON.parse(reconcileText) as ReconcileReport).unknownLines : [];
  const families = result.status === 'failed' ? null : await checkPublishedFamilies(ROOT);
  const toAdd = families?.check?.toAdd ?? [];
  await output({
    status: result.status,
    action: decision.action,
    version: report.version ?? '',
    hash: repo?.contentHash ?? '',
    prod_hash: prod?.contentHash ?? '',
    unknown_lines: unknown.length,
    families_to_add: toAdd.length,
    proposals: unknown.length + toAdd.length > 0,
  });
  const d = report.diff;
  await summary([
    `## Catalogue : ${decision.action === 'fail' ? '✘' : '✔'} ${result.status} → ${decision.action}`,
    '',
    `${decision.reason}.`,
    '',
    '| | |', '|---|---|',
    `| Version figée | ${report.version ?? '—'} (CommunityDragon ${report.cdragonPatch ?? '—'}) |`,
    `| Empreinte construite | \`${report.contentHash ?? '—'}\` |`,
    `| Main | \`${repo?.contentHash ?? '—'}\` |`,
    `| Production | ${prodUrl ? `\`${prod?.contentHash ?? 'illisible'}\` (${prodUrl})` : 'non configurée'} |`,
    `| Écart | ${d ? `+${d.skinsAdded.length} / −${d.skinsRemoved.length} entrées, +${d.championsAdded.length} champions` : '—'} |`,
    `| Emotes, icônes, objets, dates | ${extras ? `${extras.status}${extras.manifest ? ` : ${extras.manifest.emote.total} emotes, ${extras.manifest.icon.total} icônes, ${extras.manifest.item?.total ?? 0} objets, ${extras.manifest.releases.skins} skins datés, ajouts connus : ${extras.manifest.emote.withAdded ?? 0} emotes et ${extras.manifest.icon.withAdded ?? 0} icônes` : ''}` : 'non lancées'} |`,
    `| Couverture des gammes | ${report.familiesCoverage ? `${(report.familiesCoverage.coverage * 100).toFixed(2)} %${report.familiesCoverage.namesVerified ? '' : ', **skinlines.json indisponible**'}` : '—'} |`,
    `| Lignes inconnues (PR) | ${unknown.length ? unknown.map((u) => `${u.lineId} ${u.name ?? '?'}`).join(', ') : '0'} |`,
    `| Familles à ajouter à la liste cible (PR) | ${toAdd.length ? toAdd.join(', ') : '0'} |`,
    `| Durée | ${report.durationsMs.total ?? 0} ms |`,
    '',
    '### Erreurs', '', list(report.errors), '',
    '### Avertissements', '', list([...report.warnings, ...(extras?.warnings ?? [])]), '',
  ].join('\n'), opt('summary-out'));
  return decision.action === 'fail' ? 1 : 0;
}

async function smokeCmd(): Promise<number> {
  const url = opt('url');
  if (!url) {
    console.error('smoke : --url requis');
    return 2;
  }
  let hash = opt('hash') ?? null;
  if (flag('expect-repo')) {
    const p = await readPublished(ROOT);
    hash = p.state === 'ok' ? p.manifest.contentHash : null;
    if (!hash) {
      console.error('smoke : catalogue du dépôt illisible');
      return 1;
    }
  }
  const wait = Number(opt('wait') ?? 0);
  const f = (u: string, i?: RequestInit): Promise<Response> => fetch(u, i);
  const r = hash && wait > 0 ? await waitForHash(url, hash, f, { timeoutMs: wait * 1000, log }) : await smoke(url, hash, f);
  const extras = flag('expect-repo') ? (await validateCollectibles(ROOT)).manifest : null;
  r.checks.push(...(await smokeCollectibles(url, extras, f, { timeoutMs: wait * 1000 })));
  r.ok = r.checks.every((c) => c.ok);
  const md = renderSmoke(`Contrôle de ${url}`, r);
  console.error(md);
  await summary(md, opt('summary-out'));
  return r.ok ? 0 : 1;
}

async function rollbackCmd(): Promise<number> {
  const reason = opt('reason') ?? 'retour arrière manuel (workflow_dispatch)';
  const r = await rollbackCatalog(ROOT, git, { reason, today: today() });
  const families = await checkPublishedFamilies(ROOT);
  if (families.markdown !== null) await writeFile(join(ROOT, FAMILIES_DIFF_PATH), families.markdown);
  await output({ from_version: r.from.version, from_hash: r.from.contentHash, to_version: r.to.version, hash: r.to.contentHash, commit: r.commit });
  await summary([
    '## Retour arrière du catalogue', '',
    `- Retiré : ${r.from.version} \`${r.from.contentHash}\` (inscrit dans \`data/catalog-rejected.json\`)`,
    `- Rétabli : ${r.to.version} \`${r.to.contentHash}\` (fichiers du commit ${r.commit.slice(0, 12)})`,
    `- Raison : ${reason}`, '',
  ].join('\n'), opt('summary-out'));
  return 0;
}

async function proposeCmd(): Promise<number> {
  const published = await readPublished(ROOT);
  if (published.state !== 'ok') {
    console.error('propose-families : catalogue publié inutilisable, lancer d’abord la synchro');
    return 1;
  }
  const { manifest, catalog } = published;
  const cache = opt('cache');
  const reconcileText = await readTextOrNull(join(ROOT, reconcilePath(manifest.version)));
  const unknown = reconcileText ? (JSON.parse(reconcileText) as ReconcileReport).unknownLines : [];
  const cached = cache ? await readTextOrNull(join(resolve(cache), `cdSkinlines-${manifest.cdragonPatch}.json`)) : null;
  const skinlines = cached !== null
    ? (JSON.parse(cached) as { id: number; name: string }[])
    : await getJson(sourceUrls(manifest.version, manifest.locale).cdSkinlines, { fetch: (u, i) => fetch(u, i) }).then((j) => j as { id: number; name: string }[], () => null);

  const map = FamilyMapSchema.parse(JSON.parse(await readFile(join(ROOT, FAMILY_MAP_PATH), 'utf8')));
  const proposed = proposeFamilies(map, unknown, skinlines, { today: today(), cdragonPatch: manifest.cdragonPatch });
  let current = catalog;
  if (proposed.map !== map) {
    await writeFile(join(ROOT, FAMILY_MAP_PATH), `${JSON.stringify(proposed.map, null, 2)}\n`);
    const r = await runSync(cache, undefined);
    if (r.status === 'failed') {
      console.error('propose-families : la synchro avec la table proposée échoue (voir les erreurs)');
      return 1;
    }
    const after = await readPublished(ROOT);
    if (after.state === 'ok') current = after.catalog;
  }
  // Familles proposées (≥ 6 champions) hors liste cible : ajoutées à la liste, dans la même PR.
  const first = await checkPublishedFamilies(ROOT);
  const target = TargetFamiliesSchema.parse(JSON.parse(await readFile(join(ROOT, TARGET_FAMILIES_PATH), 'utf8')));
  const { target: nextTarget, added } = addTargets(target, first.check?.toAdd ?? []);
  if (added.length) await writeFile(join(ROOT, TARGET_FAMILIES_PATH), `${JSON.stringify(nextTarget, null, 2)}\n`);
  const final = await checkPublishedFamilies(ROOT);
  if (final.markdown !== null) await writeFile(join(ROOT, FAMILIES_DIFF_PATH), final.markdown);
  for (const e of final.errors) console.error(`✘ ${e}`);

  const skin = new Map(current.skins.map((s) => [s.id, s.name]));
  const fam = new Map(current.families.map((f) => [f.id, f]));
  const body = renderProposals({
    version: manifest.version,
    proposals: proposed.proposals,
    added,
    skinName: (id) => skin.get(id) ?? '?',
    familyCounts: (id) => {
      const f = fam.get(id);
      return f ? { skins: f.skinCount, champions: f.championCount, listed: f.listed } : null;
    },
  });
  const changed = proposed.map !== map || added.length > 0;
  const titleParts = [
    proposed.proposals.filter((p) => p.kind === 'new').length && `${proposed.proposals.filter((p) => p.kind === 'new').length} nouvelle(s) famille(s)`,
    proposed.proposals.filter((p) => p.kind === 'extend').length && `${proposed.proposals.filter((p) => p.kind === 'extend').length} ligne(s) rattachée(s)`,
    added.length && `${added.length} famille(s) à la liste cible`,
  ].filter(Boolean);
  await output({ changed, title: `catalog(families): ${titleParts.join(', ') || 'aucune proposition'} (${manifest.version})` });
  const out = opt('body-out');
  if (out) {
    await mkdir(dirname(resolve(out)), { recursive: true });
    await writeFile(resolve(out), body);
  }
  console.error(body);
  return final.errors.length ? 1 : 0;
}

const commands: Record<string, () => Promise<number>> = { plan, smoke: smokeCmd, rollback: rollbackCmd, 'propose-families': proposeCmd };
const run = command ? commands[command] : undefined;
if (!run) {
  console.error(`usage : catalog-pipeline.ts <${Object.keys(commands).join(' | ')}> [options]`);
  process.exit(2);
}
process.exit(await run());
