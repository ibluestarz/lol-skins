#!/usr/bin/env node
// T01 — Implémentation de référence des règles de docs/regles.md.
//
// Calcule les exemples chiffrés de la matrice des six modes à partir d'une
// version Data Dragon et d'un patch CommunityDragon FIGÉS, puis vérifie les
// scénarios du ticket. Sans dépendance (Node >= 20, fetch natif).
//
// Ce n'est PAS le catalogue de T05 : c'est le contrat exécutable que T07 porte
// en TypeScript (src/domain/scope.ts) et que ses tests doivent reproduire.
//
// Usage :
//   node scripts/rules-examples.mjs [--ddragon 16.23.1] [--cdragon 16.23]
//        [--cache <dir>] [--out reports/rules-examples.json] [--md]
//
// Code de sortie : 0 si tous les contrôles passent, 1 sinon.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// ---------------------------------------------------------------- options
const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : fallback;
};
const DDRAGON = opt('ddragon', '16.23.1');
const CDRAGON = opt('cdragon', '16.23');
const CACHE = opt('cache', null);
const OUT = opt('out', null);
const MD = args.includes('--md');
/** Table canonique des familles (T06), lue par la CLI seulement : l'import reste sans effet. */
const FAMILY_MAP = join(dirname(fileURLToPath(import.meta.url)), 'family-map.json');

const SOURCES = {
  champions: `https://ddragon.leagueoflegends.com/cdn/${DDRAGON}/data/en_US/championFull.json`,
  cdSkins: `https://raw.communitydragon.org/${CDRAGON}/plugins/rcp-be-lol-game-data/global/default/v1/skins.json`,
  cdSkinlines: `https://raw.communitydragon.org/${CDRAGON}/plugins/rcp-be-lol-game-data/global/default/v1/skinlines.json`,
};

async function load(name) {
  const file = CACHE ? join(CACHE, `${name}-${name === 'champions' ? DDRAGON : CDRAGON}.json`) : null;
  if (file) {
    try {
      return JSON.parse(await readFile(file, 'utf8'));
    } catch {
      /* absent du cache : on télécharge */
    }
  }
  const res = await fetch(SOURCES[name]);
  if (!res.ok) throw new Error(`${SOURCES[name]} → HTTP ${res.status}`);
  const text = await res.text();
  if (file) {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, text);
  }
  return JSON.parse(text);
}

// ------------------------------------------------------------- référentiels
/** Raretés, de la plus haute à la plus basse (ordre d'affichage et de tri). §4 */
export const RARITIES = [
  ['kTranscendent', 'transcendent', 'Transcendent'],
  ['kExalted', 'exalted', 'Exalted'],
  ['kUltimate', 'ultimate', 'Ultimate'],
  ['kMythic', 'mythic', 'Mythic'],
  ['kLegendary', 'legendary', 'Legendary'],
  ['kEpic', 'epic', 'Epic'],
  ['kRare', 'rare', 'Rare'],
  ['kNoRarity', 'standard', 'Standard'],
];
const RARITY_BY_SOURCE = new Map(RARITIES.map(([src, id]) => [src, id]));
const RARITY_IDS = new Set(RARITIES.map(([, id]) => id));

/** Seuil de proposition d'une famille : 6 champions distincts, sauf famille `pinned` (T06). */
export const FAMILY_THRESHOLD = 6;

/**
 * Index d'une table de familles (scripts/family-map.json, T06) : rattachement par ID
 * de ligne CommunityDragon, jamais par nom. Une famille a soit `lines`, soit `flag`
 * (champ booléen de skins.json, ex. `isLegacy`).
 */
function familyIndex(familyMap) {
  const byLine = new Map();
  for (const f of familyMap.families) for (const l of f.lines ?? []) byLine.set(l, f.id);
  return {
    ids: familyMap.families.map((f) => f.id),
    byLine,
    ignored: new Set(familyMap.ignoredLines.map((i) => i.id)),
    flags: familyMap.families.filter((f) => f.flag).map((f) => [f.flag, f.id]),
    pinned: new Set(familyMap.families.filter((f) => f.pinned).map((f) => f.id)),
  };
}
const NO_FAMILIES = { families: [], ignoredLines: [] };
const byCodePoint = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// ---------------------------------------------------------------- catalogue
/**
 * Construit le périmètre PC live selon §2 (inclusion / exclusion), avec rareté (§4)
 * et familles. `familyMap` : contenu de scripts/family-map.json (aucune famille par défaut).
 * @param {any} ddChampions
 * @param {any} cdSkins
 * @param {any[]} cdSkinlines
 * @param {{ families: any[], ignoredLines: any[] }} [familyMap]
 */
export function buildCatalog(ddChampions, cdSkins, cdSkinlines, familyMap = NO_FAMILIES) {
  const fam = familyIndex(familyMap);
  const cdById = new Map(Object.values(cdSkins).map((s) => [s.id, s]));
  // Paliers : IDs listés dans questSkinInfo.tiers d'un AUTRE skin (Risen → Immortalized Legend, K/DA ALL OUT Seraphine).
  // D3 révisée le 29/11/2026 : chaque palier a sa propre illustration et devient une entrée ; absent de CommunityDragon,
  // il hérite de la rareté et des gammes de son palier de départ.
  const tierOf = new Map();
  for (const s of cdById.values()) {
    for (const t of s.questSkinInfo?.tiers ?? []) if (t.id !== s.id) tierOf.set(t.id, s.id);
  }
  const knownLines = new Set(cdSkinlines.map((l) => l.id));

  const champions = [];
  const skins = [];
  const excluded = { chroma: 0, cdOnly: [] };
  const tiers = [];
  const gaps = [];
  const seen = new Set();

  for (const c of Object.values(ddChampions.data)) {
    const championId = Number(c.key);
    champions.push({ championId, alias: c.id, name: c.name });
    for (const s of c.skins) {
      const id = Number(s.id);
      if (s.parentSkin !== undefined) { excluded.chroma++; continue; }
      if (tierOf.has(id)) tiers.push({ id, name: s.name, of: tierOf.get(id) });
      if (id !== championId * 1000 + s.num) gaps.push({ id, issue: 'id ≠ championId × 1000 + num' });
      if (seen.has(id)) { gaps.push({ id, issue: 'skinId en double' }); continue; }
      seen.add(id);

      const isBase = s.num === 0;
      const cd = cdById.get(id) ?? (tierOf.has(id) ? cdById.get(tierOf.get(id)) : undefined);
      let rarityId = null;
      if (!cd) gaps.push({ id, name: s.name, issue: 'absent de CommunityDragon : rareté et gammes inconnues' });
      else if (!isBase) {
        rarityId = RARITY_BY_SOURCE.get(cd.rarity) ?? null;
        if (!rarityId) gaps.push({ id, name: s.name, issue: `rareté inconnue « ${cd.rarity} »` });
      }
      const lineIds = isBase ? [] : (cd?.skinLines ?? []).map((l) => Number(l.id));
      for (const l of lineIds) if (!knownLines.has(l)) gaps.push({ id, issue: `ligne ${l} absente de skinlines.json` });
      if (familyMap !== NO_FAMILIES) {
        for (const l of lineIds) if (!fam.byLine.has(l) && !fam.ignored.has(l)) gaps.push({ id, issue: `ligne ${l} absente de family-map.json` });
      }
      const flagged = isBase || !cd ? [] : fam.flags.filter(([flag]) => cd[flag] === true).map(([, f]) => f);
      const familyIds = [...new Set([...lineIds.map((l) => fam.byLine.get(l)).filter(Boolean), ...flagged])].sort(byCodePoint);

      skins.push({ skinId: id, championId, num: s.num, name: isBase ? 'Base skin' : s.name, isBase, rarityId, lineIds, familyIds });
    }
  }
  const ddIds = new Set(skins.map((s) => s.skinId));
  for (const s of cdById.values()) if (!ddIds.has(s.id)) excluded.cdOnly.push({ id: s.id, name: s.name });

  champions.sort((a, b) => a.championId - b.championId);
  skins.sort((a, b) => a.skinId - b.skinId);
  // Toutes les familles connues, proposées ou non (D10) : champions distincts hors bases.
  const families = fam.ids.map((fid) => {
    const members = skins.filter((s) => s.familyIds.includes(fid));
    const championCount = new Set(members.map((s) => s.championId)).size;
    const pinned = fam.pinned.has(fid);
    return { id: fid, skinCount: members.length, championCount, pinned, listed: championCount >= FAMILY_THRESHOLD || pinned };
  }).sort((a, b) => byCodePoint(a.id, b.id));
  return { champions, skins, families, excluded, tiers, gaps };
}

// ------------------------------------------------------------ règles §3–§5

/**
 * Normalise un périmètre : dédoublonne, valide, trie, et applique la
 * canonisation inter-modes (§5.3). Lève une erreur si le périmètre est invalide.
 */
export function canonicalize(catalog, mode, scope = []) {
  const champIds = new Set(catalog.champions.map((c) => c.championId));
  const uniq = [...new Set(scope)];
  switch (mode) {
    case 'full':
    case 'best':
      if (scope.length) throw new Error(`${mode} n'accepte aucun périmètre`);
      return { mode, scope: [] };
    case 'single':
    case 'multi': {
      // Conversion AVANT dédoublonnage : ["105", 105] est un seul champion (§5.2).
      const ids = [...new Set(scope.map(Number))].sort((a, b) => a - b);
      if (!ids.length) throw new Error(`${mode} : au moins un champion`);
      for (const id of ids) if (!champIds.has(id)) throw new Error(`champion inconnu ${id}`);
      if (mode === 'single' && ids.length !== 1) throw new Error('single : exactement un champion');
      return { mode: ids.length === 1 ? 'single' : 'multi', scope: ids };
    }
    case 'lines': {
      if (!uniq.length) throw new Error('lines : au moins une famille');
      // D10 : toutes les familles connues, y compris sous le seuil.
      const known = new Set(catalog.families.map((f) => f.id));
      for (const f of uniq) if (!known.has(f)) throw new Error(`famille inconnue ${f}`);
      return { mode, scope: uniq.sort(byCodePoint) };
    }
    case 'rarity': {
      if (!uniq.length) throw new Error('rarity : au moins une rareté');
      for (const r of uniq) if (!RARITY_IDS.has(r)) throw new Error(`rareté inconnue ${r}`);
      return { mode, scope: uniq.sort(byCodePoint) };
    }
    default:
      throw new Error(`mode inconnu ${mode}`);
  }
}

/** Grammaire de la clé de brouillon (§5.1). */
export const DRAFT_KEY_RE = /^(?:(?:full|best|emotes|icons|items):all|single:[1-9]\d*|multi:[1-9]\d*(?:\+[1-9]\d*)+|(?:lines|rarity):[a-z0-9]+(?:-[a-z0-9]+)*(?:\+[a-z0-9]+(?:-[a-z0-9]+)*)*)$/;

/** Clé de brouillon (§5) : `mode:scope` après canonisation. */
export function draftKey(catalog, mode, scope) {
  const c = canonicalize(catalog, mode, scope);
  return `${c.mode}:${c.scope.length ? c.scope.join('+') : 'all'}`;
}

/** Clés de carte éligibles (§1), triées par ID croissant. */
export function eligibleKeys(catalog, mode, scope) {
  const c = canonicalize(catalog, mode, scope);
  const set = new Set(c.scope);
  const pick = (pred) => catalog.skins.filter(pred).map((s) => s.skinId);
  switch (c.mode) {
    case 'full': return pick(() => true);
    case 'best': return catalog.champions.map((ch) => ch.championId);
    case 'single':
    case 'multi': return pick((s) => set.has(s.championId));
    case 'lines': return pick((s) => s.familyIds.some((f) => set.has(f)));
    case 'rarity': return pick((s) => !s.isBase && s.rarityId !== null && set.has(s.rarityId));
  }
}

// ----------------------------------------------------------------- exemples
function describe(catalog, mode, scope) {
  const keys = eligibleKeys(catalog, mode, scope);
  const c = canonicalize(catalog, mode, scope);
  if (c.mode === 'best') return { key: draftKey(catalog, mode, scope), cards: keys.length, champions: keys.length, bases: 0 };
  const skinsById = new Map(catalog.skins.map((s) => [s.skinId, s]));
  const cards = keys.map((k) => skinsById.get(k));
  return {
    key: draftKey(catalog, mode, scope),
    cards: cards.length,
    champions: new Set(cards.map((s) => s.championId)).size,
    bases: cards.filter((s) => s.isBase).length,
  };
}

async function main() {
  const [dd, cdSkins, cdSkinlines] = await Promise.all([load('champions'), load('cdSkins'), load('cdSkinlines')]);
  const familyMap = JSON.parse(await readFile(FAMILY_MAP, 'utf8'));
  const catalog = buildCatalog(dd, cdSkins, cdSkinlines, familyMap);
  const champ = (alias) => {
    const c = catalog.champions.find((x) => x.alias === alias);
    if (!c) throw new Error(`alias inconnu ${alias}`);
    return c.championId;
  };
  const SWAIN = champ('Swain');
  const FIZZ = champ('Fizz');
  const NOCTURNE = champ('Nocturne');

  const rawDdEntries = Object.values(dd.data).reduce((n, c) => n + c.skins.length, 0);
  const totals = {
    ddragonVersion: dd.version,
    cdragonPatch: CDRAGON,
    ddragonSkinEntries: rawDdEntries,
    champions: catalog.champions.length,
    entries: catalog.skins.length,
    bases: catalog.skins.filter((s) => s.isBase).length,
    nonBase: catalog.skins.filter((s) => !s.isBase).length,
    excludedChromas: catalog.excluded.chroma,
    tierEntries: catalog.tiers,
    excludedCdOnly: catalog.excluded.cdOnly.length,
    byRarity: Object.fromEntries(RARITIES.map(([, id]) => [id, catalog.skins.filter((s) => s.rarityId === id).length])),
    gaps: catalog.gaps,
  };

  const examples = [
    ['Full Collection', 'full', []],
    ['Best Skin per Champion', 'best', []],
    ['Skin Lines', 'lines', ['star-guardian']],
    ['Skin Lines', 'lines', ['project']],
    ['Skin Lines', 'lines', ['project', 'star-guardian']],
    ['Skin Lines', 'lines', ['elderwood', 'coven']],
    ['Single Champion', 'single', [SWAIN]],
    ['Single Champion', 'single', [FIZZ]],
    ['Single Champion', 'single', [NOCTURNE]],
    ['Selected Champions', 'multi', [SWAIN, FIZZ]],
    ['Selected Champions', 'multi', [FIZZ, SWAIN]],
    ['Selected Champions', 'multi', [FIZZ]],
    ['Skin Rarity', 'rarity', ['mythic']],
    ['Skin Rarity', 'rarity', ['ultimate', 'mythic']],
    ['Skin Rarity', 'rarity', ['transcendent', 'exalted']],
  ].map(([label, mode, scope]) => ({ label, mode, input: scope, ...describe(catalog, mode, scope) }));

  // Détails Swain / Fizz / familles pour la relecture.
  const skinsOf = (id) => catalog.skins.filter((s) => s.championId === id);
  const famSkins = (f) => catalog.skins.filter((s) => s.familyIds.includes(f));
  const details = {
    swain: skinsOf(SWAIN).map((s) => `${s.skinId} ${s.name}${s.rarityId ? ` [${s.rarityId}]` : ''}`),
    fizz: skinsOf(FIZZ).map((s) => `${s.skinId} ${s.name}${s.rarityId ? ` [${s.rarityId}]` : ''}`),
    starGuardian: { skins: famSkins('star-guardian').length, champions: new Set(famSkins('star-guardian').map((s) => s.championId)).size },
    project: { skins: famSkins('project').length, champions: new Set(famSkins('project').map((s) => s.championId)).size },
    kda: (({ skinCount, championCount, pinned, listed }) => ({ skins: skinCount, champions: championCount, pinned, listed }))(catalog.families.find((f) => f.id === 'kda')),
    families: { known: catalog.families.length, listed: catalog.families.filter((f) => f.listed).length },
    multiLineSkins: catalog.skins.filter((s) => s.lineIds.length > 1).map((s) => `${s.skinId} ${s.name} lignes ${s.lineIds.join('+')}`),
    bestSwainFizz: 'Swain et Fizz : 1 carte chacun (clé = championId)',
  };

  // Contrôles : scénarios du ticket + invariants du contrat.
  const ex = (mode, scope) => examples.find((e) => e.mode === mode && JSON.stringify(e.input) === JSON.stringify(scope));
  const mSF = ex('multi', [SWAIN, FIZZ]);
  const checks = [
    ['multi Swain+Fizz = |Swain| + |Fizz|', mSF.cards === skinsOf(SWAIN).length + skinsOf(FIZZ).length],
    ['multi Swain+Fizz contient 2 bases', mSF.bases === 2],
    ['clé multi indépendante de l’ordre', mSF.key === ex('multi', [FIZZ, SWAIN]).key],
    ['multi à 1 champion = single', ex('multi', [FIZZ]).key === ex('single', [FIZZ]).key],
    ['1 base par champion', totals.bases === totals.champions && catalog.champions.every((c) => skinsOf(c.championId).filter((s) => s.isBase).length === 1)],
    ['full = toutes les entrées', ex('full', []).cards === totals.entries],
    ['best = 1 carte par champion', ex('best', []).cards === totals.champions],
    ['lines : union dédupliquée ≤ somme', (() => {
      const u = ex('lines', ['elderwood', 'coven']).cards;
      return u === famSkins('coven').length + famSkins('elderwood').length - 1;
    })()],
    ['rarity : aucune base', ['mythic', 'ultimate', 'transcendent', 'exalted', 'standard'].every((r) => eligibleKeys(catalog, 'rarity', [r]).every((k) => k % 1000 !== 0))],
    ['rarity : partition des non-bases', RARITIES.reduce((n, [, id]) => n + eligibleKeys(catalog, 'rarity', [id]).length, 0) === totals.nonBase - catalog.gaps.filter((g) => g.issue.startsWith('rareté') || g.issue.startsWith('absent')).length],
    ['chaque palier est une entrée (D3 révisée)', catalog.tiers.every((t) => catalog.skins.some((s) => s.skinId === t.id))],
    ['grammaire des clés de brouillon', examples.every((e) => DRAFT_KEY_RE.test(e.key))],
    ['tri numérique des champions (pas lexicographique)', mSF.key === `multi:${Math.min(SWAIN, FIZZ)}+${Math.max(SWAIN, FIZZ)}`],
    ['clé lines / rarity indépendante de l’ordre', draftKey(catalog, 'lines', ['star-guardian', 'project']) === draftKey(catalog, 'lines', ['project', 'star-guardian'])
      && draftKey(catalog, 'rarity', ['ultimate', 'mythic']) === draftKey(catalog, 'rarity', ['mythic', 'ultimate'])],
    ['doublons du périmètre ignorés, y compris "105" et 105', draftKey(catalog, 'multi', [FIZZ, SWAIN, FIZZ]) === mSF.key
      && draftKey(catalog, 'multi', [String(FIZZ), SWAIN, FIZZ]) === mSF.key
      && draftKey(catalog, 'multi', [String(FIZZ), FIZZ]) === `single:${FIZZ}`],
    ['espaces de clés disjoints (championId < 1000 ≤ skinId)', catalog.champions.every((c) => c.championId > 0 && c.championId < 1000) && catalog.skins.every((s) => s.skinId >= 1000)],
    ['skinId = championId × 1000 + num', catalog.gaps.every((g) => !g.issue.startsWith('id ≠'))],
    ['skinIds uniques', new Set(catalog.skins.map((s) => s.skinId)).size === catalog.skins.length],
    // Borne du seuil sur les données réelles : attrape un « > » au lieu de « >= », ou un compte faux.
    ['familles : à 5 champions masquée, à 6 proposée (borne du seuil)', (() => {
      const free = catalog.families.filter((f) => !f.pinned);
      const at = (n) => free.filter((f) => f.championCount === n);
      return at(FAMILY_THRESHOLD - 1).length > 0 && at(FAMILY_THRESHOLD - 1).every((f) => !f.listed)
        && at(FAMILY_THRESHOLD).length > 0 && at(FAMILY_THRESHOLD).every((f) => f.listed)
        && free.every((f) => f.listed === (f.championCount >= 6));
    })()],
    ['familles : K/DA proposé malgré 5 champions (pinned)', (() => {
      const k = catalog.families.find((f) => f.id === 'kda');
      return k !== undefined && k.pinned && k.listed && k.championCount < FAMILY_THRESHOLD;
    })()],
    ['familles : aucune base rattachée', catalog.skins.every((s) => !s.isBase || s.familyIds.length === 0)],
    ['périmètre invalide rejeté', ['full:x', 'single:2', 'single:0', 'lines:inconnue', 'rarity:base'].every((c) => {
      const [m, s] = c.split(':');
      const scope = m === 'full' ? ['x'] : m === 'single' ? (s === '2' ? [SWAIN, FIZZ] : [Number(s)]) : [s];
      try { canonicalize(catalog, m, scope); return false; } catch { return true; }
    })],
  ];
  const failed = checks.filter(([, ok]) => !ok);

  const report = { generatedFrom: SOURCES, totals, examples, details, checks: checks.map(([name, ok]) => ({ name, ok })) };
  if (OUT) {
    await mkdir(dirname(OUT), { recursive: true });
    await writeFile(OUT, `${JSON.stringify(report, null, 2)}\n`);
  }
  if (MD) {
    console.log('| Mode | Entrée | Clé de brouillon | Cartes | Champions | Bases |\n|---|---|---|---:|---:|---:|');
    for (const e of examples) {
      const input = e.input.length ? e.input.map((v) => catalog.champions.find((c) => c.championId === v)?.alias ?? v).join(' + ') : '—';
      console.log(`| ${e.label} | ${input} | \`${e.key}\` | ${e.cards} | ${e.champions} | ${e.bases} |`);
    }
  } else if (!OUT) {
    console.log(JSON.stringify(report, null, 2));
  }
  for (const [name, ok] of checks) console.error(`${ok ? '✔' : '✘'} ${name}`);
  if (failed.length) process.exit(1);
}

// Exécuté seulement en direct : l'import (T07) ne déclenche ni réseau ni sortie.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
