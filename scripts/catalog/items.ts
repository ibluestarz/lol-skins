// T22 — Objets du jeu, actuels et supprimés (docs/catalogue.md §11).
// Source : Data Dragon `item.json`, dernière version de chaque patch depuis 3.6. Historique versionné
// (data/item-history.json) : pour chaque ID, ses noms successifs, avec premier et dernier patch, et le dernier patch
// où il était proposé dans chaque mode. Règles relues à la main (data/item-rules.json) : noms, renommages, exclusions.
// Une carte par nom : Infinity Edge a un ID par mode (3031, 223031, 773031…), un seul objet pour le joueur.

import { z } from 'zod';
import type { Collectible } from '../../src/catalog/collectibles.ts';
import { ITEM_MODES, type ItemMode, MAP_MODES } from '../../src/catalog/itemModes.ts';
import { patchOrder } from '../../src/catalog/patchName.ts';
import { lastVersions } from './added.ts';
import { getJson, HttpError, type NetOptions, pool } from './net.ts';

export const ITEM_HISTORY_PATH = 'data/item-history.json';
export const ITEM_RULES_PATH = 'data/item-rules.json';
/** Première archive Data Dragon : un objet déjà là est « au plus tard » de ce patch. */
export const ITEM_FIRST_PATCH = '3.6';
/** À partir de ce patch, `maps` liste toutes les cartes ; avant, seulement les exclusions (défauts dans `basic.maps`). */
const EXPLICIT_MAPS = '5.18';
/** Une archive avec moins d'objets est cassée : traitée comme manquante. */
const MIN_ITEMS = 100;
const VERSIONS_URL = 'https://ddragon.leagueoflegends.com/api/versions.json';

const PatchSchema = z.string().regex(/^\d+\.\d+$/);
const ModesSchema = z.partialRecord(z.enum(ITEM_MODES), PatchSchema);
const SegmentSchema = z.strictObject({
  name: z.string(),
  first: PatchSchema,
  last: PatchSchema,
  /** Dernière version Data Dragon qui contenait l'ID sous ce nom : son image. */
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  modes: ModesSchema,
});
export type Segment = z.infer<typeof SegmentSchema>;
export const ItemHistorySchema = z.strictObject({
  $comment: z.string(),
  /** Dernier patch lu ; `null` : historique à construire. */
  scanned: PatchSchema.nullable(),
  /** Patchs sans archive utilisable. */
  gaps: z.array(PatchSchema),
  ids: z.record(z.string().regex(/^\d+$/), z.array(SegmentSchema).min(1)),
});
export type ItemHistory = z.infer<typeof ItemHistorySchema>;

export const ItemRulesSchema = z.strictObject({
  $comment: z.string(),
  /** Morceaux retirés de tous les noms (expressions régulières, insensibles à la casse). */
  strip: z.array(z.string()),
  /** Renommages d'un même objet : ancien nom → nom de la carte. Une clé ajoutée ne change jamais la clé de carte. */
  aliases: z.record(z.string(), z.string()),
  exclude: z.strictObject({
    /** Noms exacts, après `strip`. */
    names: z.array(z.string()),
    /** Expressions régulières sur le nom, insensibles à la casse. */
    patterns: z.array(z.string()),
    /** IDs relus un par un (entrées techniques au nom d'un vrai objet). */
    ids: z.array(z.int().min(1)),
  }),
  /** Mode imposé à des IDs que les cartes Data Dragon placent mal ou pas du tout. */
  modes: z.array(z.strictObject({ ids: z.array(z.int().min(1)).min(1), mode: z.enum(ITEM_MODES), why: z.string() })),
});
export type ItemRules = z.infer<typeof ItemRulesSchema>;

const ItemFileSchema = z.looseObject({
  basic: z.looseObject({ maps: z.record(z.string(), z.boolean()).optional() }).optional(),
  data: z.record(z.string(), z.looseObject({ name: z.string().optional(), maps: z.record(z.string(), z.boolean()).optional() })),
});

const ENTITIES: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'", nbsp: ' ' };
/** Nom lisible : sans balises ni entités, espaces réduits. */
export const plainName = (raw: string): string =>
  raw
    .replace(/<[^>]*>/g, '')
    .replace(/&(#39|[a-z]+);/gi, (m, e: string) => ENTITIES[e.toLowerCase()] ?? m)
    .replace(/\s+/g, ' ')
    .trim();

export interface ScannedItem {
  readonly name: string;
  readonly modes: readonly ItemMode[];
}

/** IDs d'une archive `item.json` avec leur nom et leurs modes. Les clés non numériques (anciens objets de test) sont ignorées. */
export function scanItems(raw: unknown, patch: string): Map<number, ScannedItem> {
  const file = ItemFileSchema.parse(raw);
  const explicit = patchOrder(patch) >= patchOrder(EXPLICIT_MAPS);
  const defaults = explicit ? {} : (file.basic?.maps ?? {});
  const out = new Map<number, ScannedItem>();
  for (const [key, item] of Object.entries(file.data)) {
    if (!/^[1-9]\d*$/.test(key)) continue;
    const id = Number(key);
    const maps = { ...defaults, ...item.maps };
    let modes = [...new Set(Object.entries(maps).flatMap(([map, on]) => (on && MAP_MODES[map] ? [MAP_MODES[map]] : [])))];
    // Objets de Classic Rift (77xxxx) : aussi marqués ARAM pour une file temporaire, ils n'existent que dans Classic.
    if (id >= 770000 && id < 780000) modes = modes.filter((m) => m === 'classic');
    out.set(id, { name: plainName(item.name ?? ''), modes: ITEM_MODES.filter((m) => modes.includes(m)) });
  }
  return out;
}

export interface ItemSnapshot {
  readonly patch: string;
  readonly version: string;
  /** `null` : pas d'archive utilisable pour ce patch. */
  readonly items: ReadonlyMap<number, ScannedItem> | null;
}

/**
 * Ajoute des relevés, du plus ancien au plus récent, à partir du dernier patch lu (compris : il a pu changer depuis).
 * Même nom que le dernier segment de l'ID : le segment s'allonge, même après une absence ; sinon, nouveau segment.
 */
export function recordItems(history: ItemHistory, snapshots: readonly ItemSnapshot[]): ItemHistory {
  const ids: Record<string, Segment[]> = Object.fromEntries(Object.entries(history.ids).map(([k, s]) => [k, s.map((x) => ({ ...x, modes: { ...x.modes } }))]));
  const gaps = [...history.gaps];
  let scanned = history.scanned;
  for (const { patch, version, items } of snapshots) {
    if (scanned !== null && patchOrder(patch) < patchOrder(scanned)) continue;
    if (!items || items.size < MIN_ITEMS) {
      if (patch !== scanned && !gaps.includes(patch)) gaps.push(patch);
      scanned = patch;
      continue;
    }
    for (const [id, { name, modes }] of items) {
      const segments = (ids[String(id)] ??= []);
      let seg = segments.at(-1);
      if (seg?.name !== name) {
        seg = { name, first: patch, last: patch, version, modes: {} };
        segments.push(seg);
      }
      seg.last = patch;
      seg.version = version;
      for (const m of modes) seg.modes[m] = patch;
    }
    scanned = patch;
  }
  const sorted = Object.fromEntries(Object.entries(ids).sort(([a], [b]) => Number(a) - Number(b)));
  return { ...history, scanned, gaps, ids: sorted };
}

/** Un ID par ligne : des diffs git lisibles. */
export const formatItemHistory = (h: ItemHistory): string =>
  `{\n  "$comment": ${JSON.stringify(h.$comment)},\n  "scanned": ${JSON.stringify(h.scanned)},\n  "gaps": ${JSON.stringify(h.gaps)},\n  "ids": {\n${Object.entries(h.ids)
    .map(([id, s]) => `    ${JSON.stringify(id)}: ${JSON.stringify(s)}`)
    .join(',\n')}\n  }\n}\n`;

/**
 * Historique à jour jusqu'au patch courant (`current` : son archive, déjà lue). Lit aussi chaque patch manqué depuis le
 * dernier relevé. Un 404 est un trou ; toute autre erreur est levée et rien n'avance.
 */
export async function updateItemHistory(history: ItemHistory, current: ItemSnapshot, net: NetOptions): Promise<ItemHistory> {
  const { scanned } = history;
  if (scanned !== null && patchOrder(current.patch) < patchOrder(scanned)) return history;
  if (scanned === current.patch) return recordItems(history, [current]);
  const from = patchOrder(scanned ?? ITEM_FIRST_PATCH);
  const todo = [...lastVersions(await getJson(VERSIONS_URL, net))].filter(([p]) => patchOrder(p) >= from && patchOrder(p) < patchOrder(current.patch));
  const past = await pool(todo, 6, async ([patch, version]): Promise<ItemSnapshot> => {
    try {
      return { patch, version, items: scanItems(await getJson(itemFileUrl(version), net), patch) };
    } catch (e) {
      if (e instanceof HttpError && e.status === 404) return { patch, version, items: null };
      throw e;
    }
  });
  return recordItems(history, [...past, current]);
}

export const itemFileUrl = (version: string): string => `https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/item.json`;

/** Clé de carte : FNV-1a 31 bits du nom de groupe. Stable tant que le nom de groupe ne change pas. */
export function itemKey(group: string): number {
  let h = 0x811c9dc5;
  for (const ch of new TextEncoder().encode(group)) {
    h ^= ch;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h & 0x7fffffff;
}

/** Applique `strip` : nom affiché. */
export const cleanItemName = (name: string, rules: ItemRules): string =>
  rules.strip.reduce((n, re) => n.replace(new RegExp(re, 'gi'), ''), name).replace(/\s+/g, ' ').trim();

/** Nom de groupe : alias appliqué, minuscules, sans « The » initial ni ponctuation (« 'Your Cut' » = « Your Cut »). */
export function groupOf(clean: string, rules: ItemRules): string {
  const named = rules.aliases[clean] ?? clean;
  return named
    .toLowerCase()
    .replace(/^the\s+/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const later = (a: string, b: string): boolean => patchOrder(a) > patchOrder(b);

interface Part {
  readonly id: number;
  readonly name: string;
  readonly seg: Segment;
  readonly modes: Partial<Record<ItemMode, string>>;
}

/**
 * Cartes des objets : une par nom de groupe, tous ses IDs confondus. Nom et image : ceux de la partie la plus récente
 * (à égalité, le plus petit ID, celui de la Faille). Erreur si deux groupes tombent sur la même clé.
 */
export function buildItems(history: ItemHistory, rules: ItemRules): Collectible[] {
  if (history.scanned === null) throw new Error('historique des objets vide');
  const scanned = history.scanned;
  const excludedIds = new Set(rules.exclude.ids);
  const excludedNames = new Set(rules.exclude.names);
  const patterns = rules.exclude.patterns.map((p) => new RegExp(p, 'i'));
  const forced = new Map(rules.modes.flatMap((r) => r.ids.map((id) => [id, r.mode] as const)));
  const groups = new Map<string, Part[]>();
  for (const [key, segments] of Object.entries(history.ids)) {
    const id = Number(key);
    if (excludedIds.has(id)) continue;
    for (const seg of segments) {
      const name = cleanItemName(seg.name, rules);
      if (!name || excludedNames.has(name) || patterns.some((re) => re.test(name))) continue;
      let modes: Partial<Record<ItemMode, string>> = seg.modes;
      const mode = forced.get(id);
      if (mode) modes = { [mode]: seg.last };
      // Objets d'Arena (22xxxx) sans carte : la boutique d'Arena les propose quand même.
      else if (!Object.keys(modes).length && id >= 220000 && id < 230000) modes = { arena: seg.last };
      const group = groupOf(name, rules);
      const parts = groups.get(group) ?? [];
      parts.push({ id, name: rules.aliases[name] ?? name, seg, modes });
      groups.set(group, parts);
    }
  }
  const keys = new Map<number, string>();
  const items: Collectible[] = [];
  for (const [group, parts] of groups) {
    const id = itemKey(group);
    const other = keys.get(id);
    if (other !== undefined) throw new Error(`clé d'objet en double : « ${other} » et « ${group} »`);
    keys.set(id, group);
    const main = parts.reduce((a, b) => (later(b.seg.last, a.seg.last) || (b.seg.last === a.seg.last && b.id < a.id) ? b : a));
    const modes: Partial<Record<ItemMode, string>> = {};
    let first = main.seg.first;
    let last = main.seg.last;
    for (const p of parts) {
      if (later(first, p.seg.first)) first = p.seg.first;
      if (later(p.seg.last, last)) last = p.seg.last;
      for (const [m, patch] of Object.entries(p.modes) as [ItemMode, string][]) if (!modes[m] || later(patch, modes[m])) modes[m] = patch;
    }
    const ordered = Object.fromEntries(ITEM_MODES.filter((m) => modes[m]).map((m) => [m, modes[m] as string]));
    // Fin de vie : dernier patch où un mode le proposait (les objets de Swarm restent dans les fichiers, sans carte,
    // après la fin du mode) ; sans mode connu, dernier patch où il figurait dans les fichiers.
    const inModes = Object.values(ordered);
    if (inModes.length) last = inModes.reduce((a, b) => (later(b, a) ? b : a));
    items.push({
      type: 'item',
      id,
      name: main.name,
      image: `${main.seg.version}/img/item/${main.id}.png`,
      rarityId: null,
      team: null,
      added: first === ITEM_FIRST_PATCH ? { patch: first, atLatest: true } : { patch: first },
      item: { modes: ordered, now: ITEM_MODES.filter((m) => modes[m] === scanned), last },
    });
  }
  return items.sort((a, b) => a.id - b.id);
}
