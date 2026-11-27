#!/usr/bin/env node
// T02 — Sonde des sources : Data Dragon, CommunityDragon, politiques Riot.
//
// Produit trois rapports déterministes à partir de versions FIGÉES :
//   reports/sample-swain-fizz.json  Data Dragon et CommunityDragon côte à côte (Swain, Fizz)
//   reports/skinline-proof.md       IDs réels des gammes de référence, 6 skins contrôlés par famille
//   reports/gaps.md                 registre numéroté des écarts entre sources
// et vérifie que docs/policy.md cite toujours mot pour mot les pages en ligne.
//
// TypeScript « effaçable » sans dépendance : s'exécute tel quel avec Node >= 22.18
// (`node scripts/probe-sources.ts`) et, une fois T03 livré, avec `pnpm tsx`.
// Le périmètre (chromas, paliers, entrées CommunityDragon seules) vient de
// buildCatalog (scripts/rules-examples.mjs, contrat T01), jamais recodé ici.
//
// Usage :
//   node scripts/probe-sources.ts [--ddragon 16.23.1] [--cdragon 16.23]
//        [--cache <dir>] [--out-dir reports]
//
// Code de sortie : 0 si tous les contrôles passent, 1 sinon.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCatalog } from './rules-examples.mjs';

// ------------------------------------------------------------------ types
interface DdSkin { id: string | number; num: number; name: string; chromas?: boolean; parentSkin?: number }
interface DdChampion { id: string; key: string; name: string; skins: DdSkin[] }
interface DdFile { version: string; data: Record<string, DdChampion> }
interface CdLineRef { id: number }
interface CdSkin {
  id: number; name: string; isBase: boolean; rarity: string; isLegacy: boolean;
  skinLines: CdLineRef[] | null; questSkinInfo?: { tiers?: { id: number }[] };
}
interface CdChampion { id: number; alias: string; skins: CdSkin[] }
interface CdSkinline { id: number; name: string }
interface CatalogSkin {
  skinId: number; championId: number; num: number; name: string; isBase: boolean;
  rarityId: string | null; lineIds: number[]; familyIds: string[];
}
interface Catalog {
  champions: { championId: number; alias: string; name: string }[];
  skins: CatalogSkin[];
  excluded: { chroma: number; tier: { id: number; name: string; of: number }[]; cdOnly: { id: number; name: string }[] };
  gaps: { id: number; name?: string; issue: string }[];
}
type Check = [name: string, ok: boolean];

// ---------------------------------------------------------------- options
const args = process.argv.slice(2);
const opt = (name: string, fallback: string | null): string | null => {
  const i = args.indexOf(`--${name}`);
  const v = i >= 0 ? args[i + 1] : undefined;
  return v && !v.startsWith('--') ? v : fallback;
};
const DDRAGON = opt('ddragon', '16.23.1') as string;
const CDRAGON = opt('cdragon', '16.23') as string;
const CACHE = opt('cache', null);
const OUT_DIR = opt('out-dir', 'reports') as string;
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const DD = 'https://ddragon.leagueoflegends.com';
const CD = `https://raw.communitydragon.org/${CDRAGON}/plugins/rcp-be-lol-game-data/global/default/v1`;
const CHAMPS = ['Swain', 'Fizz'] as const;

const SOURCES = {
  versions: `${DD}/api/versions.json`,
  championFull: `${DD}/cdn/${DDRAGON}/data/en_US/championFull.json`,
  ...Object.fromEntries(CHAMPS.map((a) => [`dd:${a}`, `${DD}/cdn/${DDRAGON}/data/en_US/champion/${a}.json`])),
  classic: `${DD}/cdn/${DDRAGON}/data/en_US/mode/classic/champion.json`,
  cdSkins: `${CD}/skins.json`,
  cdSkinlines: `${CD}/skinlines.json`,
} as Record<string, string>;
const cdChampionUrl = (id: number): string => `${CD}/champions/${id}.json`;
const loadingUrl = (alias: string, num: number): string => `${DD}/cdn/img/champion/loading/${alias}_${num}.jpg`;
const splashUrl = (alias: string, num: number): string => `${DD}/cdn/img/champion/splash/${alias}_${num}.jpg`;

/** Pages dont docs/policy.md cite des extraits, avec la date de mise à jour relevée en T02. */
const POLICY_PAGES = [
  { url: 'https://developer.riotgames.com/policies/general', updated: 'LAST UPDATED: MAY 29, 2025' },
  { url: 'https://developer.riotgames.com/policies/game-specific', updated: 'LAST UPDATED: AUGUST 21, 2026' },
  { url: 'https://developer.riotgames.com/docs/lol', updated: null },
  { url: 'https://www.riotgames.com/en/legal', updated: 'Last Updated: August 2018' },
  { url: 'https://communitydragon.org/docs/assets', updated: null },
  { url: 'https://communitydragon.org/', updated: null },
] as const;
const PRODUCT = 'League of Skins';
const NOTICES = [
  {
    name: 'mention General Policies',
    template: "[Your product] isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.",
    placeholder: '[Your product]',
  },
  {
    name: 'avis Legal Jibber Jabber §6',
    template: `[The title of your Project] was created under Riot Games' "Legal Jibber Jabber" policy using assets owned by Riot Games. Riot Games does not endorse or sponsor this project.`,
    placeholder: '[The title of your Project]',
  },
] as const;

/**
 * Gammes de référence. Les IDs attendus viennent de docs/regles.md §6 (T01) ;
 * la sonde les retrouve par NOM EXACT dans skinlines.json, puis vérifie qu'aucune
 * autre ligne du même motif n'existe (nouvelle saison, sous-gamme).
 */
const FAMILY_PROOF = [
  { family: 'star-guardian', label: 'Star Guardian (toutes saisons)', names: ['Star Guardian Season 1', 'Star Guardian Season 2', 'Star Guardian Season 3', 'Star Guardian Season 4'], expect: [19, 20, 119, 161], pattern: /star guardian/i },
  { family: 'project', label: 'PROJECT', names: ['PROJECT'], expect: [18], pattern: /^project\b/i },
  { family: 'program', label: 'Program', names: ['Program'], expect: [17], pattern: /^program\b/i },
  { family: 'blood-moon', label: 'Blood Moon', names: ['Blood Moon'], expect: [12], pattern: /blood moon/i },
  { family: 'kda', label: 'K/DA', names: ['K/DA'], expect: [91], pattern: /k\/da|firestarter/i },
] as const;
/** Sous-gammes citées par les tickets T02 et T06 : on prouve leur présence ou leur absence. */
const KDA_SUBLINES = ['K/DA ALL OUT', 'K/DA FIRESTARTER'] as const;
const LEGACY_LINE_NAME = 'Legacy';
const SAMPLE_SIZE = 6;
/**
 * Casse historique des fichiers d'image Data Dragon (chemins sensibles à la casse).
 * Ce n'est PAS une règle de calcul : la sonde teste l'URL standard (`id` + `num`),
 * puis cette variante seulement si elle échoue, et consigne chaque cas (gaps G11).
 */
const IMAGE_ALIAS_FALLBACK: Record<string, string> = { Fiddlesticks: 'FiddleSticks' };

// ---------------------------------------------------------------- réseau
async function fetchText(url: string): Promise<string> {
  let last: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'league-of-skins-probe/1.0' } });
      if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`);
      return await res.text();
    } catch (err) {
      last = err;
      await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
    }
  }
  throw last;
}

/** JSON figé par version : mis en cache si --cache, sinon téléchargé. */
async function loadJson<T>(name: string, url: string): Promise<T> {
  const file = CACHE ? join(CACHE, `${name.replace(/[^\w.-]+/g, '_')}-${url.includes(CD) ? CDRAGON : DDRAGON}.json`) : null;
  if (file && name !== 'versions') {
    try {
      return JSON.parse(await readFile(file, 'utf8')) as T;
    } catch {
      /* absent du cache : on télécharge */
    }
  }
  const text = await fetchText(url);
  if (file) {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, text);
  }
  return JSON.parse(text) as T;
}

/** Statut HTTP d'une image (HEAD, GET en repli si HEAD est refusé). */
async function status(url: string): Promise<number> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      let res = await fetch(url, { method: 'HEAD' });
      if (res.status === 405) res = await fetch(url);
      return res.status;
    } catch {
      await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
    }
  }
  return 0;
}

async function pool<T, R>(items: readonly T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i] as T);
    }
  };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, worker));
  return out;
}

// ------------------------------------------------------- texte des pages
const ENTITIES: Record<string, string> = {
  amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ', rsquo: '’', lsquo: '‘',
  ldquo: '“', rdquo: '”', hellip: '…', mdash: '—', ndash: '–', middot: '·', laquo: '«', raquo: '»',
};
/** HTML → texte brut : balises retirées, entités décodées, blancs réduits à une espace. */
function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n: string) => ENTITIES[n.toLowerCase()] ?? m)
    .replace(/\s+/g, ' ');
}
const squash = (s: string): string => s.replace(/\s+/g, ' ').trim();

/**
 * Extraits cités dans docs/policy.md : chaque ligne `> …` hors gabarit, découpée
 * sur « […] » (coupe éditoriale). Chaque fragment doit exister tel quel en ligne.
 */
function policyQuotes(md: string): string[] {
  const out: string[] = [];
  for (const line of md.split('\n')) {
    if (!line.startsWith('> ')) continue;
    for (const part of line.slice(2).split('[…]')) {
      const frag = squash(part);
      if (frag.length >= 12) out.push(frag);
    }
  }
  return out;
}

// --------------------------------------------------------------- rapports
const byNum = (a: number, b: number): number => a - b;
const md = (s: string): string => s.replace(/\|/g, '\\|');

function missingNums(nums: number[]): number[] {
  const max = Math.max(...nums);
  const have = new Set(nums);
  return Array.from({ length: max + 1 }, (_, i) => i).filter((n) => !have.has(n));
}

function compactRanges(ns: number[]): string {
  const out: string[] = [];
  for (let i = 0; i < ns.length; i++) {
    let j = i;
    while (j + 1 < ns.length && (ns[j + 1] as number) === (ns[j] as number) + 1) j++;
    out.push(i === j ? `${ns[i]}` : `${ns[i]}–${ns[j]}`);
    i = j;
  }
  return out.join(', ');
}

/** Échantillon déterministe : le premier skin (ID croissant) de chaque champion, jusqu'à n. */
function spreadSample(skins: CatalogSkin[], n: number): CatalogSkin[] {
  const seen = new Set<number>();
  const out: CatalogSkin[] = [];
  for (const s of [...skins].sort((a, b) => a.skinId - b.skinId)) {
    if (seen.has(s.championId)) continue;
    seen.add(s.championId);
    out.push(s);
    if (out.length === n) break;
  }
  return out;
}

async function main(): Promise<void> {
  const checks: Check[] = [];
  const check = (name: string, ok: boolean): void => { checks.push([name, ok]); };

  // 1. Téléchargements figés -------------------------------------------------
  const [versions, full, classic, cdSkinsRaw, cdSkinlines, ...ddChamps] = await Promise.all([
    loadJson<string[]>('versions', SOURCES.versions as string),
    loadJson<DdFile>('championFull', SOURCES.championFull as string),
    loadJson<DdFile>('classic', SOURCES.classic as string),
    loadJson<Record<string, CdSkin>>('cdSkins', SOURCES.cdSkins as string),
    loadJson<CdSkinline[]>('cdSkinlines', SOURCES.cdSkinlines as string),
    ...CHAMPS.map((a) => loadJson<DdFile>(`dd-${a}`, SOURCES[`dd:${a}`] as string)),
  ]);
  const catalog = buildCatalog(full, cdSkinsRaw, cdSkinlines) as Catalog;
  const cdSkins = new Map(Object.values(cdSkinsRaw).map((s) => [s.id, s]));
  const lineById = new Map(cdSkinlines.map((l) => [l.id, l]));
  const aliasOf = new Map(catalog.champions.map((c) => [c.championId, c.alias]));
  const fixture = JSON.parse(await readFile(join(ROOT, 'reports/rules-examples.json'), 'utf8')) as {
    details: Record<string, string[]>;
  };

  check(`Data Dragon ${DDRAGON} publiée (versions.json)`, versions.includes(DDRAGON));
  if (versions[0] !== DDRAGON) console.error(`ℹ version la plus récente : ${versions[0]} (figée : ${DDRAGON})`);
  check(`CommunityDragon ${CDRAGON} = major.minor de Data Dragon`, DDRAGON.split('.').slice(0, 2).join('.') === CDRAGON);

  // 2. Swain et Fizz côte à côte --------------------------------------------
  const sample = [];
  const imageJobs: { key: string; url: string }[] = [];
  for (const [i, alias] of CHAMPS.entries()) {
    const ddFile = ddChamps[i] as DdFile;
    const dd = ddFile.data[alias] as DdChampion;
    const championId = Number(dd.key);
    const cdChamp = await loadJson<CdChampion>(`cd-champion-${championId}`, cdChampionUrl(championId));
    const cdById = new Map(cdChamp.skins.map((s) => [s.id, s]));
    const retained = dd.skins.filter((s) => s.parentSkin === undefined);
    const fullSkins = (full.data[alias] as DdChampion).skins;

    check(`${alias} : fiche champion = championFull (id, num, name, parentSkin)`,
      JSON.stringify(dd.skins.map((s) => [String(s.id), s.num, s.name, s.parentSkin ?? null]))
        === JSON.stringify(fullSkins.map((s) => [String(s.id), s.num, s.name, s.parentSkin ?? null])));

    const skins = retained.map((s) => {
      const id = Number(s.id);
      const cd = cdById.get(id) ?? null;
      const flat = cdSkins.get(id) ?? null;
      const isBase = s.num === 0;
      const images: Record<string, string | { url: string; status: number }> = { loading: loadingUrl(alias, s.num), splash: splashUrl(alias, s.num) };
      return {
        id,
        num: s.num,
        ddName: s.name,
        uiName: isBase ? 'Base skin' : s.name,
        isBase,
        cd: cd && {
          id: cd.id,
          name: cd.name,
          skinLines: (cd.skinLines ?? []).map((l) => ({ id: l.id, name: lineById.get(l.id)?.name ?? null })),
          rarity: cd.rarity,
          isLegacy: cd.isLegacy,
        },
        match: {
          idRule: id === championId * 1000 + s.num,
          inCdChampion: cd !== null,
          cdChampionEqualsSkinsJson: !!cd && !!flat && cd.name === flat.name && cd.rarity === flat.rarity
            && cd.isLegacy === flat.isLegacy && JSON.stringify(cd.skinLines ?? []) === JSON.stringify(flat.skinLines ?? []),
          name: isBase ? (s.name === 'default' && cd?.name === dd.name ? 'base: DD « default », CD = nom du champion' : 'différent')
            : cd?.name === s.name ? 'identique' : 'différent',
        },
        images,
      };
    });
    const nums = skins.map((s) => s.num).sort(byNum);
    const fixtureIds = (fixture.details[alias.toLowerCase()] ?? []).map((l) => Number(l.split(' ')[0]));
    const cdOnly = cdChamp.skins.filter((s) => !skins.some((k) => k.id === s.id)).map((s) => ({ id: s.id, name: s.name }));

    check(`${alias} : chaque entrée non chroma a un num entier`, skins.every((s) => Number.isInteger(s.num)));
    check(`${alias} : skinId = championId × 1000 + num`, skins.every((s) => s.match.idRule));
    check(`${alias} : une seule base`, skins.filter((s) => s.isBase).length === 1);
    check(`${alias} : mêmes IDs que la fixture T01 (${fixtureIds.length})`, JSON.stringify(skins.map((s) => s.id)) === JSON.stringify(fixtureIds));
    check(`${alias} : chaque entrée existe dans CommunityDragon champions/${championId}.json`, skins.every((s) => s.match.inCdChampion) && cdOnly.length === 0);
    check(`${alias} : champions/${championId}.json = skins.json (nom, rareté, gammes, legacy)`, skins.every((s) => s.match.cdChampionEqualsSkinsJson));
    check(`${alias} : noms non-base identiques entre les sources`, skins.every((s) => s.isBase || s.match.name === 'identique'));

    sample.push({
      championId,
      alias,
      name: dd.name,
      counts: { ddEntries: dd.skins.length, chromas: dd.skins.length - retained.length, retained: skins.length, cdSkins: cdChamp.skins.length },
      nums,
      missingNums: missingNums(nums),
      skins,
      cdOnly,
    });
  }
  const swain = sample[0] as (typeof sample)[number];
  check('Swain : « Chosen of the Wolf Swain » présent (50032) et son Prestige (50033)',
    swain.skins.some((s) => s.id === 50032 && s.ddName === 'Chosen of the Wolf Swain')
      && swain.skins.some((s) => s.id === 50033 && s.ddName === 'Prestige Chosen of the Wolf Swain'));

  // 3. Gammes de référence --------------------------------------------------
  const lineByName = new Map<string, CdSkinline[]>();
  for (const l of cdSkinlines) lineByName.set(l.name.trim(), [...(lineByName.get(l.name.trim()) ?? []), l]);
  const nonBase = catalog.skins.filter((s) => !s.isBase);
  const families = FAMILY_PROOF.map((f) => {
    const resolved = f.names.map((n) => ({ name: n, ids: (lineByName.get(n) ?? []).map((l) => l.id) }));
    const ids = resolved.flatMap((r) => r.ids).sort(byNum);
    const discovered = cdSkinlines.filter((l) => f.pattern.test(l.name)).map((l) => l.id).sort(byNum);
    const skins = nonBase.filter((s) => s.lineIds.some((l) => (f.expect as readonly number[]).includes(l)));
    const perLine = f.expect.map((id) => {
      const ls = nonBase.filter((s) => s.lineIds.includes(id));
      return { id, name: lineById.get(id)?.name ?? '?', skins: ls.length, champions: new Set(ls.map((s) => s.championId)).size };
    });
    const picks = spreadSample(skins, SAMPLE_SIZE);
    check(`${f.label} : noms exacts → IDs ${f.expect.join(', ')}`, resolved.every((r) => r.ids.length === 1) && JSON.stringify(ids) === JSON.stringify([...f.expect]));
    check(`${f.label} : aucune autre ligne au motif ${f.pattern}`, JSON.stringify(discovered) === JSON.stringify([...f.expect].sort(byNum)));
    check(`${f.label} : au moins ${SAMPLE_SIZE} skins réels sur ${SAMPLE_SIZE} champions`, picks.length === SAMPLE_SIZE || f.family === 'kda');
    return { ...f, ids, skins, champions: new Set(skins.map((s) => s.championId)).size, perLine, picks };
  });
  const fam = (id: string) => families.find((f) => f.family === id) as (typeof families)[number];
  check('Program et PROJECT : deux IDs distincts (scénario 2)', fam('program').ids[0] !== fam('project').ids[0]);
  const kdaSub = KDA_SUBLINES.map((n) => ({
    name: n,
    lineIds: [...lineByName.entries()].filter(([k]) => k.toLowerCase() === n.toLowerCase()).flatMap(([, ls]) => ls.map((l) => l.id)),
    skins: nonBase.filter((s) => s.name.toUpperCase().includes(n)),
  }));
  check('K/DA ALL OUT et FIRESTARTER : aucune ligne propre, tous leurs skins dans la ligne 91',
    kdaSub.every((k) => k.lineIds.length === 0 && k.skins.length > 0 && k.skins.every((s) => s.lineIds.includes(91))));
  check('K/DA : moins de 6 champions, donc `pinned` requis (T06)', fam('kda').champions < 6);

  const legacyLine = (lineByName.get(LEGACY_LINE_NAME) ?? [])[0]?.id ?? null;
  const legacyFlag = nonBase.filter((s) => cdSkins.get(s.skinId)?.isLegacy === true);
  const legacyInLine = legacyLine === null ? [] : nonBase.filter((s) => s.lineIds.includes(legacyLine));
  const legacyBoth = legacyInLine.filter((s) => cdSkins.get(s.skinId)?.isLegacy === true);

  // 4. Images : audit complet loading + splash du catalogue ----------------
  for (const s of catalog.skins) {
    const a = aliasOf.get(s.championId) as string;
    imageJobs.push({ key: `${s.skinId}:loading`, url: loadingUrl(a, s.num) }, { key: `${s.skinId}:splash`, url: splashUrl(a, s.num) });
  }
  const uniqueJobs = [...new Map(imageJobs.map((j) => [j.url, j])).values()];
  const statuses = new Map<string, number>();
  await pool(uniqueJobs, 16, async (j) => { statuses.set(j.url, await status(j.url)); });
  const imageFailures = await pool(
    catalog.skins.flatMap((s) => (['loading', 'splash'] as const).map((kind) => {
      const a = aliasOf.get(s.championId) as string;
      return { skin: s, alias: a, kind, url: (kind === 'loading' ? loadingUrl : splashUrl)(a, s.num) };
    })).filter((j) => statuses.get(j.url) !== 200),
    6,
    async (j) => {
      const alt = IMAGE_ALIAS_FALLBACK[j.alias];
      const fixUrl = alt ? (j.kind === 'loading' ? loadingUrl : splashUrl)(alt, j.skin.num) : null;
      return { ...j, status: statuses.get(j.url) ?? 0, fixUrl, fixStatus: fixUrl ? await status(fixUrl) : null };
    },
  );
  const okOrFixed = (url: string): boolean => statuses.get(url) === 200 || imageFailures.some((f) => f.url === url && f.fixStatus === 200);
  check(`images : ${catalog.skins.length * 2} URL loading + splash du catalogue → 200, ou 200 via la casse historique (G11)`,
    imageFailures.every((f) => f.fixStatus === 200));
  for (const c of sample) {
    for (const s of c.skins) {
      s.images = Object.fromEntries(Object.entries(s.images).map(([k, url]) => [k, { url: url as string, status: statuses.get(url as string) ?? 0 }]));
    }
    check(`${c.alias} : image loading 200 pour chaque entrée (scénario 1)`, c.skins.every((s) => (s.images.loading as { status: number }).status === 200));
    check(`${c.alias} : splash 200 pour chaque entrée`, c.skins.every((s) => (s.images.splash as { status: number }).status === 200));
  }
  for (const f of families) {
    check(`${f.label} : loading 200 sur l'échantillon (casse historique incluse)`, f.picks.every((p) => okOrFixed(loadingUrl(aliasOf.get(p.championId) as string, p.num))));
  }

  // 5. Politique : dérive des mentions et des citations --------------------
  const policyMd = await readFile(join(ROOT, 'docs/policy.md'), 'utf8');
  const pages = await Promise.all(POLICY_PAGES.map(async (p) => ({ ...p, text: htmlToText(await fetchText(p.url)) })));
  const allText = pages.map((p) => p.text).join(' ');
  const general = pages[0] as (typeof pages)[number];
  const legal = pages[3] as (typeof pages)[number];
  for (const p of pages) if (p.updated) check(`politique : « ${p.updated} » inchangé sur ${p.url}`, p.text.includes(p.updated) && policyMd.includes(p.updated));
  for (const [n, page] of [[NOTICES[0], general], [NOTICES[1], legal]] as const) {
    const ours = n.template.replace(n.placeholder, PRODUCT);
    check(`politique : ${n.name} présente mot pour mot en ligne`, page.text.includes(n.template));
    check(`politique : ${n.name} recopiée dans docs/policy.md (gabarit et texte UI)`, policyMd.includes(n.template) && policyMd.includes(ours));
  }
  const quotes = policyQuotes(policyMd);
  const stale = quotes.filter((q) => !allText.includes(q));
  for (const q of stale) console.error(`  citation introuvable en ligne : « ${q.slice(0, 90)}… »`);
  check(`politique : ${quotes.length} citations de docs/policy.md présentes mot pour mot en ligne`, stale.length === 0);

  // 6. Écarts et contrôles sans écart --------------------------------------
  const allDd = Object.values(full.data).flatMap((c) => c.skins);
  const nameDiffs = nonBase.filter((s) => { const c = cdSkins.get(s.skinId); return c && c.name !== s.name; });
  const champsWithHoles = catalog.champions.filter((c) => {
    const nums = catalog.skins.filter((s) => s.championId === c.championId).map((s) => s.num);
    return missingNums(nums).length > 0;
  });
  // Numéros sautés, par cause : chroma (parentSkin), palier exclu (T01 D3) ou non attribué.
  const holes = { chroma: 0, tier: 0, free: 0 };
  for (const c of Object.values(full.data)) {
    const kept = catalog.skins.filter((x) => x.championId === Number(c.key)).map((x) => x.num);
    const entryAt = new Map(c.skins.map((x) => [x.num, x]));
    for (const n of missingNums(kept)) {
      const e = entryAt.get(n);
      holes[!e ? 'free' : e.parentSkin !== undefined ? 'chroma' : 'tier']++;
    }
  }
  const classicChamps = Object.keys(classic.data).length;
  const classicSampleOverlap = ['Swain', 'Fizz'].filter((a) => `Jade_${a}` in classic.data);
  const gaps = [
    {
      id: 'G01', kind: 'input-missing', title: 'Extrait de démo et prototype absents',
      finding: 'Le ticket demande de « comparer avec l’extrait de démo », mais ni le prototype ni `data/catalog-import.json` ne sont dans le dépôt.',
      evidence: 'Comparaison faite contre la fixture T01 `reports/rules-examples.json` : Swain 11 et Fizz 14 entrées, mêmes IDs (contrôles ✔).',
      next: 'Ouvert : l’import est toujours absent. T05 compare le catalogue à la fixture T01 (`pnpm catalog:validate` : 173 champions, 2 140 entrées, IDs Swain et Fizz) ; refaire la comparaison si l’import réapparaît.',
    },
    {
      id: 'G02', kind: 'name-diverges', title: 'Nom de la base : « default » contre nom du champion',
      finding: `Data Dragon nomme chaque base \`default\` (${catalog.skins.filter((s) => s.isBase).length} bases), CommunityDragon lui donne le nom du champion (« Swain »). Hors bases : ${nameDiffs.length} divergence de nom sur ${nonBase.length} skins.`,
      evidence: 'Swain : `50000` DD « default » / CD « Swain ». Voir `sample-swain-fizz.json` → `match.name`.',
      next: 'Résolu (T05) : la base porte `isBase: true` et le nom « Base skin » (T01 §2) ; Data Dragon et CommunityDragon ne sont rapprochés que par l’ID (`scripts/catalog/build.ts`).',
    },
    {
      id: 'G03', kind: 'num-holes', title: 'Numéros de skin à trous',
      finding: `${champsWithHoles.length} champions sur ${catalog.champions.length} ont des \`num\` non contigus. Sur les ${holes.chroma + holes.tier + holes.free} numéros sautés, ${holes.chroma} sont portés par des chromas, ${holes.tier} par des paliers exclus (T01 D3) et ${holes.free} ne sont attribués à aucune entrée.`,
      evidence: sample.map((c) => `${c.alias} : ${c.nums.join(', ')} (manquent ${compactRanges(c.missingNums)})`).join(' · '),
      next: 'Résolu (T05) : `imageUrl` (`src/catalog/images.ts`) construit les URL depuis `num`, jamais depuis l’index dans `skins[]` ; test Vitest sur Swain (`Swain_42`).',
    },
    {
      id: 'G04', kind: 'id-type', title: 'IDs de skin en chaînes dans Data Dragon',
      finding: `${allDd.filter((s) => typeof s.id === 'string').length} des ${allDd.length} entrées \`skins[]\` de \`championFull.json\` ont un \`id\` de type chaîne (exemple de la doc Riot : mélange nombres et chaînes). CommunityDragon utilise des entiers.`,
      evidence: '`"id": "50000"` dans `champion/Swain.json` ; `"id": 50000` dans CommunityDragon.',
      next: 'Résolu (T05) : `Number(id)` puis validation zod entier à la lecture de Data Dragon, avant toute jointure (`scripts/catalog/build.ts`).',
    },
    {
      id: 'G05', kind: 'unversioned-images', title: 'Images Data Dragon non versionnées',
      finding: 'Les URL `cdn/img/champion/loading/` et `splash/` ne contiennent pas de version : figer Data Dragon ne fige pas les illustrations. Riot peut remplacer une image (mise à jour visuelle) sans changer l’URL.',
      evidence: `\`${loadingUrl('Swain', 32)}\` (aucun segment ${DDRAGON}).`,
      next: 'T12 : T05 lie les images en direct et sert `/catalog/*` en revalidation (`public/_headers`) ; cache court ou empreinte de contenu des images à trancher en T12 ; T15 : question Q1 (auto-hébergement), voir `docs/policy.md`.',
    },
    {
      id: 'G06', kind: 'cd-only', title: 'Entrées CommunityDragon seules : mode League Classic',
      finding: `${catalog.excluded.cdOnly.length} entrées de \`skins.json\` n’existent pas dans le Data Dragon de base (IDs \`60xxxxxx\`, « Classic … »). Data Dragon les publie à part dans \`data/en_US/mode/classic/\` : ${classicChamps} champions \`Jade_*\` qui reprennent les skins existants sous des IDs \`60{championId}{num}\`.`,
      evidence: `${classicSampleOverlap.map((a) => `\`Jade_${a}\``).join(' et ')} existent en mode classic et ne contiennent aucun skin absent du jeu de base.`,
      next: 'Résolu (T05) : la synchro ne lit que `data/{locale}/championFull.json` et `champion.json`, jamais `data/*/mode/` (T01 D4, test Vitest) ; les entrées seules sont comptées (`cdOnly`) dans `reports/sync-{version}.json`. Les entrées « Classic » de project_jade (`60xxxxxx`) n’entrent donc jamais dans les familles (T06) ; la ligne 234 « Classic » (96065 Prestige Classic Baron Kog’Maw) est une gamme ordinaire.',
    },
    {
      id: 'G07', kind: 'kda-sublines', title: 'K/DA ALL OUT et K/DA FIRESTARTER n’ont pas de ligne propre',
      finding: `Aucune ligne « ${KDA_SUBLINES.join(' » ni « ')} » dans \`skinlines.json\` : leurs ${kdaSub.reduce((n, k) => n + k.skins.length, 0)} skins sont déjà dans la ligne 91 « K/DA ». K/DA couvre ${fam('kda').champions} champions.`,
      evidence: 'Voir `skinline-proof.md`, section K/DA.',
      next: 'Résolu (T06) : `kda` = ligne 91 seule, `pinned: true` (`scripts/family-map.json`, docs/familles-cibles.md). Aucun regroupement par nom ; le dédoublonnage d’un skin présent dans deux lignes d’une même famille est testé (Vitest).',
    },
    {
      id: 'G08', kind: 'legacy-source', title: 'Legacy : deux sources en désaccord',
      finding: `\`skins.json\` → \`isLegacy\` marque ${legacyFlag.length} skins ; la ligne ${legacyLine} « ${LEGACY_LINE_NAME} » en contient ${legacyInLine.length}, dont ${legacyBoth.length} marqués \`isLegacy\`.`,
      evidence: 'Ex. `28031` Prestige K/DA Evelynn (2022) : `isLegacy: true`, ligne 91 seule.',
      next: `Résolu (T06) : la famille \`legacy\` vient du champ \`isLegacy\` (indépendant des gammes) ; la ligne ${legacyLine} est dans \`ignoredLines\` de \`scripts/family-map.json\`, avec sa raison, et comptée dans \`reports/reconcile-{version}.json\`.`,
    },
    {
      id: 'G09', kind: 'version-mapping', title: 'Correspondance de version Data Dragon → CommunityDragon',
      finding: `Aucune source ne publie la correspondance. Elle est déduite par \`major.minor\` (${DDRAGON} → ${CDRAGON}). \`latest\` de CommunityDragon bouge sans préavis.`,
      evidence: `\`${CD}/skins.json\` répond pour le patch figé.`,
      next: 'T14 : T05 lit CommunityDragon au chemin `major.minor` explicite, jamais `latest`, et échoue si le patch n’existe pas encore (test Vitest) ; T14 réessaie au passage suivant.',
    },
    {
      id: 'G10', kind: 'ddragon-lag', title: 'Data Dragon publié avec retard sur le patch',
      finding: '« Updating Data Dragon after each League of Legends patch is a manual process, so it is not always updated immediately after a patch. » (doc Riot)',
      evidence: `Version la plus récente au relevé : voir \`versions.json\` (figée : ${DDRAGON}).`,
      next: 'T14 : détecter la nouvelle version par `versions.json`, pas par la date du patch.',
    },
    {
      id: 'G11', kind: 'image-case', title: 'Nom de fichier d’image ≠ `id` du champion (casse)',
      finding: `Audit des ${catalog.skins.length * 2} URL (loading + splash, ${catalog.skins.length} entrées) : ${imageFailures.length} ne répondent pas 200 avec \`{id}_{num}.jpg\`, toutes ${[...new Set(imageFailures.map((f) => f.alias))].join(', ')}. Les chemins d’image de Data Dragon sont sensibles à la casse, et certains fichiers gardent l’ancienne casse ${[...new Set(imageFailures.map((f) => IMAGE_ALIAS_FALLBACK[f.alias]).filter(Boolean))].map((a) => `\`${a}\``).join(', ')}, qui répond 200 pour chacun.`,
      evidence: imageFailures.map((f) => `\`${f.skin.skinId}\` ${f.kind} ${f.status} → ${f.fixStatus}`).join(' · ') || 'aucun',
      next: 'Résolu (T05) : `pnpm catalog:sync` fait un HEAD sur chaque URL générée ; les 7 cas sont des correctifs sourcés de `scripts/overrides.json` (`imageAlias`), tout autre échec bloque la synchro et un correctif devenu inutile est signalé. Ne jamais déduire la casse.',
    },
  ];
  const catalogAnomalies = catalog.gaps;
  const noGap = [
    ['Skins Data Dragon absents de CommunityDragon', catalogAnomalies.filter((g) => g.issue.startsWith('absent')).length],
    ['Raretés inconnues', catalogAnomalies.filter((g) => g.issue.startsWith('rareté')).length],
    ['Lignes référencées absentes de `skinlines.json`', catalogAnomalies.filter((g) => g.issue.startsWith('ligne')).length],
    ['`skinId` ≠ `championId × 1000 + num`', catalogAnomalies.filter((g) => g.issue.startsWith('id ≠')).length],
    ['`skinId` en double', catalogAnomalies.filter((g) => g.issue.startsWith('skinId')).length],
    ['Noms hors base divergents entre Data Dragon et CommunityDragon', nameDiffs.length],
  ] as const;
  check('aucune anomalie de jointure dans buildCatalog (T01)', catalogAnomalies.length === 0);

  // 7. Écriture ------------------------------------------------------------
  const out = (name: string): string => resolve(ROOT, OUT_DIR, name);
  await mkdir(resolve(ROOT, OUT_DIR), { recursive: true });
  const sources = { ...SOURCES, cdChampions: sample.map((c) => cdChampionUrl(c.championId)) };
  delete (sources as Record<string, unknown>).versions;
  await writeFile(out('sample-swain-fizz.json'), `${JSON.stringify({
    generatedBy: 'scripts/probe-sources.ts',
    versions: { ddragon: DDRAGON, cdragon: CDRAGON, locale: 'en_US' },
    sources,
    note: 'Entrées skins[] sans chromas (parentSkin absent). id/num/ddName : Data Dragon ; cd : CommunityDragon champions/{id}.json, contrôlé égal à skins.json.',
    champions: sample,
  }, null, 2)}\n`);

  const L: string[] = [];
  L.push('# Preuve des gammes de référence', '');
  L.push(`Généré par \`node scripts/probe-sources.ts\`. Ne pas éditer à la main. Sources figées : Data Dragon \`${DDRAGON}\`, CommunityDragon \`${CDRAGON}\` (\`skinlines.json\`, \`skins.json\`). Périmètre T01 : skins hors base, sans chromas ni paliers, présents dans Data Dragon.`, '');
  L.push('Méthode : chaque ligne est retrouvée par **nom exact** dans `skinlines.json`, puis comparée à l’ID attendu (`docs/regles.md` §6). Une recherche par motif vérifie ensuite qu’aucune autre ligne (nouvelle saison, sous-gamme) n’existe. Les 6 skins contrôlés sont le premier skin (ID croissant) de 6 champions différents, et leur image de chargement répond 200 (directement, ou via la casse historique documentée en `gaps.md` G11).', '');
  L.push('## Synthèse', '');
  L.push('| Famille | Ligne(s) CommunityDragon | Skins | Champions | Seuil 6 champions |', '|---|---|---:|---:|---|');
  for (const f of families) {
    L.push(`| ${f.label} | ${f.perLine.map((l) => `${l.id} « ${md(l.name)} »`).join(', ')} | ${f.skins.length} | ${f.champions} | ${f.champions >= 6 ? 'atteint' : '**non atteint → `pinned` (T06)**'} |`);
  }
  L.push('', `Program (${fam('program').ids[0]}) et PROJECT (${fam('project').ids[0]}) sont deux lignes distinctes (scénario 2). Skins communs aux deux : ${fam('program').skins.filter((s) => fam('project').skins.includes(s)).length}.`, '');
  for (const f of families) {
    L.push(`## ${f.label}`, '');
    if (f.perLine.length > 1) {
      L.push('| ID | Nom exact | Skins | Champions |', '|---:|---|---:|---:|');
      for (const l of f.perLine) L.push(`| ${l.id} | ${md(l.name)} | ${l.skins} | ${l.champions} |`);
      L.push('', `Union : ${f.skins.length} skins, ${f.champions} champions (aucun skin n’est dans deux saisons : ${f.perLine.reduce((n, l) => n + l.skins, 0) === f.skins.length ? 'vérifié' : '**faux**'}).`, '');
    }
    L.push('| skinId | Skin | Champion | Rareté | Loading |', '|---:|---|---|---|---:|');
    for (const p of f.picks) {
      const url = loadingUrl(aliasOf.get(p.championId) as string, p.num);
      const fix = imageFailures.find((x) => x.url === url);
      const cell = fix ? `[${fix.status}](${url}) → [${fix.fixStatus}](${fix.fixUrl}) (G11)` : `[${statuses.get(url)}](${url})`;
      L.push(`| ${p.skinId} | ${md(p.name)} | ${aliasOf.get(p.championId)} | ${p.rarityId} | ${cell} |`);
    }
    L.push('');
    if (f.family === 'kda') {
      L.push('Sous-gammes citées par les tickets :', '');
      L.push('| Nom cherché | Ligne propre | Skins portant ce nom | Tous dans la ligne 91 |', '|---|---|---|---|');
      for (const k of kdaSub) {
        L.push(`| ${k.name} | ${k.lineIds.length ? k.lineIds.join(', ') : 'aucune'} | ${k.skins.map((s) => `${s.skinId} ${md(s.name)}`).join(' · ')} | ${k.skins.every((s) => s.lineIds.includes(91)) ? 'oui' : '**non**'} |`);
      }
      L.push('', `Tous les skins de la ligne 91 : ${f.skins.map((s) => `${s.skinId} ${md(s.name)}`).join(' · ')}.`, '');
    }
  }
  L.push('## Legacy (hors gammes, pour T06 étape 4 bis)', '');
  L.push('| Source | Skins hors base |', '|---|---:|');
  L.push(`| \`skins.json\` → \`isLegacy: true\` | ${legacyFlag.length} |`);
  L.push(`| Ligne ${legacyLine} « ${LEGACY_LINE_NAME} » de \`skinlines.json\` | ${legacyInLine.length} |`);
  L.push(`| Dans les deux | ${legacyBoth.length} |`, '');
  L.push('Les deux ne mesurent pas la même chose : voir `gaps.md` G08.', '');
  L.push('## Contrôle visuel (10 images)', '');
  L.push('Écrans de chargement à ouvrir et comparer au nom du skin. Le résultat de la relecture est consigné dans `tasks/done/T02-sources-politique.md`.', '');
  const visual = [
    ...(sample[0]?.skins.filter((s) => [0, 32, 33].includes(s.num)) ?? []).map((s) => ({ id: s.id, name: s.uiName, alias: 'Swain', num: s.num })),
    ...(sample[1]?.skins.filter((s) => [0, 15, 25].includes(s.num)) ?? []).map((s) => ({ id: s.id, name: s.uiName, alias: 'Fizz', num: s.num })),
    ...['star-guardian', 'project', 'blood-moon', 'kda'].map((id) => {
      const p = fam(id).picks[0] as CatalogSkin;
      return { id: p.skinId, name: p.name, alias: aliasOf.get(p.championId) as string, num: p.num };
    }),
  ];
  L.push('| # | skinId | Skin | Image |', '|---:|---:|---|---|');
  const effective = (url: string): string => imageFailures.find((x) => x.url === url && x.fixStatus === 200)?.fixUrl ?? url;
  visual.forEach((v, i) => L.push(`| ${i + 1} | ${v.id} | ${md(v.name)} | ${effective(loadingUrl(v.alias, v.num))} |`));
  L.push('');
  await writeFile(out('skinline-proof.md'), L.join('\n'));

  const G: string[] = [];
  G.push('# Registre des écarts entre sources', '');
  G.push(`Généré par \`node scripts/probe-sources.ts\`. Ne pas éditer à la main. Sources figées : Data Dragon \`${DDRAGON}\`, CommunityDragon \`${CDRAGON}\`. Les numéros \`Gnn\` sont stables : un écart résolu garde son numéro et passe en « résolu », un nouvel écart prend le numéro suivant. Les correctifs sourcés vont dans \`scripts/overrides.json\` (T05), jamais dans les données.`, '');
  G.push('| # | Type | Écart | Suite |', '|---|---|---|---|');
  for (const g of gaps) G.push(`| ${g.id} | \`${g.kind}\` | ${md(g.title)} | ${md(g.next.split(' : ')[0] as string)} |`);
  G.push('');
  for (const g of gaps) {
    G.push(`## ${g.id} — ${g.title}`, '', `- **Constat :** ${g.finding}`, `- **Preuve :** ${g.evidence}`, `- **Suite :** ${g.next}`, '');
  }
  G.push('## Contrôles sans écart', '', '| Contrôle | Écarts |', '|---|---:|');
  for (const [name, n] of noGap) G.push(`| ${name} | ${n} |`);
  G.push('', `Exclusions du périmètre (T01 §2, rappel) : ${catalog.excluded.chroma} chromas, ${catalog.excluded.tier.length} paliers internes, ${catalog.excluded.cdOnly.length} entrées CommunityDragon seules.`, '');
  G.push('## Contrôles automatiques', '', '| Contrôle | Résultat |', '|---|---|');
  for (const [name, ok] of checks) G.push(`| ${md(name)} | ${ok ? '✔' : '✘'} |`);
  G.push('');
  await writeFile(out('gaps.md'), G.join('\n'));

  for (const [name, ok] of checks) console.error(`${ok ? '✔' : '✘'} ${name}`);
  const failed = checks.filter(([, ok]) => !ok);
  console.error(`${checks.length - failed.length}/${checks.length} contrôles verts → ${OUT_DIR}/{sample-swain-fizz.json,skinline-proof.md,gaps.md}`);
  if (failed.length) process.exit(1);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
}
