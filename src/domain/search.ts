// T07 — Réserve (« Unranked ») : recherche, tri et groupement. Toujours dérivée, jamais stockée :
// réserve = clés éligibles − clés classées. Elle ne modifie jamais les rangs (T08 étape 5).

import { RARITIES } from '../catalog/schema.ts';
import { type ChampionGender, matchesGender } from '../catalog/genders.ts';
import { patchOrder } from '../catalog/patchName.ts';
import {
  type CardKey,
  type Catalog,
  type Champion,
  type Draft,
  collectibleTypeOf,
  type Collectible,
  type CollectibleType,
  type RarityId,
  type Skin,
  type SkinId,
  indexCatalog,
} from './model.ts';
import { rankedKeys } from './ranking.ts';
import { eligibleFor } from './scope.ts';

/**
 * Forme de comparaison : décomposition (NFKD), accents retirés, minuscules, tout ce qui n'est ni
 * lettre ni chiffre supprimé. « K/DA » → « kda », « Kai'Sa » → « kaisa », « Nunu & Willump » → « nunuwillump ».
 */
export function norm(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

/** Mots de la requête, normalisés. Tous doivent figurer dans la carte (ET). Vide = aucun filtre. */
export function queryTokens(query: string): string[] {
  return query.split(/\s+/u).map(norm).filter(Boolean);
}

export interface SkinCardView {
  readonly key: CardKey;
  readonly available: true;
  readonly kind: 'skin';
  readonly champion: Champion;
  /** Skin affiché : la carte elle-même, ou en `best` le choix (`choice`), sinon la base. */
  readonly skin: Skin;
  /** `best` : un skin autre que la base est choisi. */
  readonly chosen: boolean;
}

/** Carte d'une emote ou d'une icône (T19) : un objet, son illustration et son nom. `kind` est son type. */
export interface CollectibleCardView {
  readonly key: CardKey;
  readonly available: true;
  readonly kind: CollectibleType;
  readonly item: Collectible;
  /** Patch CommunityDragon des illustrations. */
  readonly patch: string;
}

export type CardView = SkinCardView | CollectibleCardView;

/** Clé absente du catalogue (patch suivant, données corrompues) : « Unavailable entry » (T11). */
export interface UnavailableCard {
  readonly key: CardKey;
  readonly available: false;
}

/**
 * Vues de carte mises en cache par catalogue (T12) : une même carte (même clé et, en `best`, même choix) renvoie
 * le même objet d'un rendu à l'autre, et `memo(SortableCard)` peut éviter de re-rendre les cartes inchangées.
 * Les vues sont immuables, le partage est sans risque.
 */
const views = new WeakMap<Catalog, Map<string, CardView | UnavailableCard>>();

export function resolveCard(catalog: Catalog, draft: Draft, key: CardKey): CardView | UnavailableCard {
  let cache = views.get(catalog);
  if (!cache) views.set(catalog, (cache = new Map<string, CardView | UnavailableCard>()));
  const id = draft.mode === 'best' ? `b:${key}:${draft.choice[key] ?? ''}` : `${collectibleTypeOf(draft.mode) ?? 'skin'}:${key}`;
  const hit = cache.get(id);
  if (hit) return hit;
  const view = computeCard(catalog, draft, key);
  cache.set(id, view);
  return view;
}

function computeCard(catalog: Catalog, draft: Draft, key: CardKey): CardView | UnavailableCard {
  const index = indexCatalog(catalog);
  const type = collectibleTypeOf(draft.mode);
  if (type) {
    const item = index.collectibles[type].get(key);
    return item ? { key, available: true, kind: type, item, patch: catalog.collectibles?.patch ?? '' } : { key, available: false };
  }
  if (draft.mode === 'best') {
    const champion = index.champions.get(key);
    const base = index.baseOf.get(key);
    if (!champion || !base) return { key, available: false };
    const pick = draft.choice[key];
    const chosen = pick === undefined ? undefined : index.skins.get(pick);
    // Un choix inconnu ou d'un autre champion retombe sur la base, sans erreur.
    const skin = chosen?.championId === key && !chosen.isBase ? chosen : base;
    return { key, available: true, kind: 'skin', champion, skin, chosen: skin !== base };
  }
  const skin = index.skins.get(key);
  const champion = skin ? index.champions.get(skin.championId) : undefined;
  return skin && champion ? { key, available: true, kind: 'skin', champion, skin, chosen: false } : { key, available: false };
}

const haystacks = new WeakMap<Catalog, Map<SkinId, string>>();
const RARITY_LABEL = new Map<string, string>(RARITIES.map((r) => [r.id, r.label]));

/** Texte cherchable d'un skin : champion, skin, rareté (« mythic », T09) et familles. Calculé une fois par catalogue. */
function haystackOf(catalog: Catalog, skin: Skin): string {
  let cache = haystacks.get(catalog);
  if (!cache) {
    const index = indexCatalog(catalog);
    cache = new Map(
      catalog.skins.map((s) => {
        const parts = [
          index.champions.get(s.championId)?.name ?? '',
          s.name,
          s.rarityId ? (RARITY_LABEL.get(s.rarityId) ?? '') : '',
          ...s.familyIds.map((f) => index.families.get(f)?.name ?? f),
        ];
        // Chaque partie est normalisée séparément puis jointe par un espace : un mot ne déborde pas sur le suivant.
        return [s.id, parts.map(norm).filter(Boolean).join(' ')];
      }),
    );
    haystacks.set(catalog, cache);
  }
  return cache.get(skin.id) ?? '';
}

const itemHaystacks = new WeakMap<Collectible, string>();

/** Texte cherchable d'une emote ou d'une icône : son nom seulement. */
function itemHaystack(item: Collectible): string {
  let hay = itemHaystacks.get(item);
  if (hay === undefined) itemHaystacks.set(item, (hay = norm(item.name)));
  return hay;
}

export const POOL_SORTS = ['az', 'za', 'skins', 'skin', 'rarity', 'newest', 'oldest'] as const;
/** A→Z, Z→A (champion, ou nom de l'objet), nombre de skins du champion, nom de skin, rareté, date de sortie (T19). */
export type PoolSort = (typeof POOL_SORTS)[number];

export interface PoolOptions {
  readonly search?: string;
  readonly sort?: PoolSort;
  /** « Group by champion » : modes par skin seulement, ignoré avec le tri `rarity` (qui groupe par rareté). */
  readonly group?: 'none' | 'champion';
  /**
   * Filtre de rareté de la barre de la réserve (design.md) : une rareté, ou `base` pour les skins de base.
   * Porte sur le skin affiché (en `best`, le skin choisi). Absent ou `null` : aucun filtre.
   */
  readonly rarity?: PoolRarityFilter | null;
  /**
   * Filtre « Champion gender » : le genre du champion de la carte (src/catalog/genders.ts). Un champion sans genre
   * connu passe toujours. Absent ou `null` : aucun filtre.
   */
  readonly gender?: ChampionGender | null;
  /** « Esports teams only » (T19, emotes et icônes) : seulement les objets liés à une équipe identifiée. */
  readonly teams?: boolean;
  /** Mode Items (T22) : mode de jeu de l'objet (`ItemMode`). Absent ou `null` : tous les modes, et les objets sans mode connu. */
  readonly itemMode?: string | null;
  /** Mode Items (T22) : proposé aujourd'hui (dans `itemMode`, ou un mode quelconque), supprimé, ou tout. */
  readonly period?: ItemPeriod;
}

export type ItemPeriod = 'now' | 'deleted' | 'all';

/**
 * Filtres Mode et Period des objets (T22). « now » : proposé au patch du fichier dans le mode (ou un mode) ;
 * « deleted » : proposé autrefois dans le mode (ou ailleurs), plus aujourd'hui. Un objet sans mode connu n'est retenu
 * que sans filtre de mode, et compte comme supprimé.
 */
export function matchesItem(item: Collectible, itemMode: string | null, period: ItemPeriod): boolean {
  const info = item.item;
  if (!info) return itemMode === null && period !== 'now';
  if (itemMode !== null && !(itemMode in info.modes)) return false;
  if (period === 'all') return true;
  const now = itemMode === null ? info.now.length > 0 : info.now.includes(itemMode);
  return period === 'now' ? now : !now;
}

/** Valeur du filtre de rareté : une rareté du §4, ou les skins de base. */
export type PoolRarityFilter = RarityId | 'base';

export interface PoolGroup {
  /** `all`, `champion-<id>`, un `RarityId`, `base` ou `unknown`. */
  readonly id: string;
  readonly label: string;
  readonly items: readonly CardView[];
}

export interface PoolView {
  /** Groupement réellement appliqué (l'UI affiche les en-têtes sauf pour `none`). */
  readonly grouping: 'none' | 'champion' | 'rarity';
  /** Groupes non vides, dans l'ordre d'affichage. Vide si aucune carte ne correspond. */
  readonly groups: readonly PoolGroup[];
  /** Cartes éligibles du périmètre. */
  readonly eligible: number;
  /** Cartes non classées (compteur « Unranked ») ; 0 = « All ranked ». */
  readonly unranked: number;
  /** Cartes non classées qui passent la recherche ; 0 avec `unranked > 0` = « No matching results ». */
  readonly matched: number;
}

const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true });
const RARITY_RANK = new Map<RarityId, number>(RARITIES.map((r, i) => [r.id, i]));
const BASE_RANK = RARITIES.length;
const UNKNOWN_RANK = RARITIES.length + 1;
const rankOf = (rarityId: RarityId | null): number => (rarityId === null ? UNKNOWN_RANK : (RARITY_RANK.get(rarityId) ?? UNKNOWN_RANK));
const rarityRank = (c: CardView): number => (c.kind === 'skin' && c.skin.isBase ? BASE_RANK : rankOf(rarityOf(c)));
const rarityOf = (c: CardView): RarityId | null => (c.kind === 'skin' ? c.skin.rarityId : c.item.rarityId);

/**
 * Date connue d'une carte. Skin (`released`) : le jour sert au tri, le patch est la précision de la source. Emote ou
 * icône (`added`, T20) : patch d'ajout aux fichiers du jeu, qui n'est pas une sortie.
 */
export type Release =
  | { readonly kind: 'released'; readonly date: string; readonly patch: string | null }
  | { readonly kind: 'added'; readonly patch: string; readonly atLatest: boolean };

/** Position dans le temps ; comparable entre cartes d'un même mode, donc de même nature. */
const releaseOrder = (r: Release): number => (r.kind === 'added' ? patchOrder(r.patch) : Date.parse(r.date));

const releaseIndexes = new WeakMap<Catalog, ReadonlyMap<SkinId, Release>>();

function releasesOf(catalog: Catalog): ReadonlyMap<SkinId, Release> {
  const cached = releaseIndexes.get(catalog);
  if (cached) return cached;
  const map = new Map<SkinId, Release>();
  for (const p of catalog.releases?.patches ?? []) for (const id of p.skins) map.set(id, { kind: 'released', date: p.date, patch: p.patch });
  // Une base sort avec son champion, quelle que soit la date d'un autre skin.
  for (const s of catalog.skins) {
    const date = s.isBase ? catalog.releases?.champions[String(s.championId)] : undefined;
    if (date) map.set(s.id, { kind: 'released', date, patch: null });
  }
  releaseIndexes.set(catalog, map);
  return map;
}

/** Sortie du skin affiché (en `best`, le skin choisi), ou ajout de l'emote ou de l'icône ; `null` si inconnu. */
export function releaseOf(catalog: Catalog, card: CardView): Release | null {
  if (card.kind === 'skin') return releasesOf(catalog).get(card.skin.id) ?? null;
  const { added } = card.item;
  return added ? { kind: 'added', patch: added.patch, atLatest: added.atLatest ?? false } : null;
}

/** Tris proposés dans ce mode : la rareté et la date seulement si une source fiable les donne (docs/catalogue.md §10). */
export function poolSorts(catalog: Catalog, mode: Draft['mode']): readonly PoolSort[] {
  const type = collectibleTypeOf(mode);
  if (type) {
    const items = catalog.collectibles?.[type] ?? [];
    return [
      'az',
      'za',
      ...(items.some((c) => c.rarityId !== null) ? (['rarity'] as const) : []),
      ...(items.some((c) => c.added) ? (['newest', 'oldest'] as const) : []),
    ];
  }
  const dated = releasesOf(catalog).size > 0;
  return POOL_SORTS.filter((s) => dated || (s !== 'newest' && s !== 'oldest'));
}

type Compare = (a: CardView, b: CardView) => number;

function comparator(catalog: Catalog, sort: PoolSort, mode: Draft['mode']): Compare {
  const index = indexCatalog(catalog);
  const champ: Compare = (a, b) =>
    a.kind === 'skin' && b.kind === 'skin'
      ? collator.compare(a.champion.name, b.champion.name)
      : a.kind !== 'skin' && b.kind !== 'skin'
        ? collator.compare(a.item.name, b.item.name)
        : 0;
  const num = (c: CardView): number => (c.kind === 'skin' ? c.skin.num : 0);
  // Départage stable et total : champion (ou nom de l'objet), puis num (base d'abord), puis clé.
  const tail: Compare = (a, b) => champ(a, b) || num(a) - num(b) || a.key - b.key;
  switch (sort) {
    case 'az':
      return tail;
    case 'za':
      return (a, b) => -champ(a, b) || num(a) - num(b) || a.key - b.key;
    case 'skins': {
      const count = (c: CardView): number => (c.kind === 'skin' ? (index.skinsOf.get(c.champion.id)?.length ?? 0) : 0);
      return (a, b) => count(b) - count(a) || tail(a, b);
    }
    case 'skin':
      // Les bases (« Base skin ») ne s'entassent pas sous B : elles viennent après les skins, par champion.
      return (a, b) =>
        a.kind === 'skin' && b.kind === 'skin'
          ? Number(a.skin.isBase) - Number(b.skin.isBase) || collator.compare(a.skin.name, b.skin.name) || tail(a, b)
          : tail(a, b);
    case 'rarity':
      return (a, b) => rarityRank(a) - rarityRank(b) || tail(a, b);
    case 'newest':
    case 'oldest': {
      // Date inconnue : en dernier dans les deux sens. À date égale : le nom affiché (champion pour une base), puis la clé.
      const dir = sort === 'newest' ? -1 : 1;
      const name = (c: CardView): string => (c.kind !== 'skin' ? c.item.name : mode === 'best' || c.skin.isBase ? c.champion.name : c.skin.name);
      const byName: Compare = (a, b) => collator.compare(name(a), name(b)) || tail(a, b);
      return (a, b) => {
        const x = releaseOf(catalog, a);
        const y = releaseOf(catalog, b);
        if (!x || !y) return Number(!x) - Number(!y) || byName(a, b);
        return dir * (releaseOrder(x) - releaseOrder(y)) || byName(a, b);
      };
    }
  }
}

function groupBy(items: readonly CardView[], keyOf: (c: CardView) => string, labelOf: (c: CardView) => string): PoolGroup[] {
  const groups = new Map<string, { id: string; label: string; items: CardView[] }>();
  for (const c of items) {
    const id = keyOf(c);
    const g = groups.get(id);
    if (g) g.items.push(c);
    else groups.set(id, { id, label: labelOf(c), items: [c] });
  }
  return [...groups.values()];
}

/**
 * Réserve du brouillon : clés éligibles non classées, filtrées par la recherche, triées et groupées.
 * En `best`, rareté, nom et tri `skin` utilisent le skin choisi (T09).
 */
export function pool(draft: Draft, catalog: Catalog, options: PoolOptions = {}): PoolView {
  const { search = '', sort = 'az', group = 'none', rarity = null, gender = null, teams = false, itemMode = null, period = 'all' } = options;
  const eligible = eligibleFor(catalog, draft);
  const ranked = new Set(rankedKeys(draft));
  const tokens = queryTokens(search);

  let unranked = 0;
  const items: CardView[] = [];
  for (const key of eligible) {
    if (ranked.has(key)) continue;
    unranked++;
    const card = resolveCard(catalog, draft, key);
    if (!card.available) continue;
    const isBase = card.kind === 'skin' && card.skin.isBase;
    if (rarity !== null && (rarity === 'base' ? !isBase : isBase || rarityOf(card) !== rarity)) continue;
    if (card.kind === 'skin' ? !matchesGender(card.champion.alias, gender) : teams && card.item.team === null) continue;
    if (card.kind !== 'skin' && card.item.type === 'item' && !matchesItem(card.item, itemMode, period)) continue;
    // Le texte cherchable contient le nom du champion : en `best`, celui du skin affiché suffit.
    if (tokens.length) {
      const hay = card.kind === 'skin' ? haystackOf(catalog, card.skin) : itemHaystack(card.item);
      if (!tokens.every((t) => hay.includes(t))) continue;
    }
    items.push(card);
  }
  items.sort(comparator(catalog, sort, draft.mode));

  const grouping = sort === 'rarity' ? 'rarity' : group === 'champion' && draft.mode !== 'best' && !collectibleTypeOf(draft.mode) ? 'champion' : 'none';
  const view = { grouping, eligible: eligible.length, unranked, matched: items.length } as const;
  if (!items.length) return { ...view, groups: [] };
  switch (grouping) {
    case 'rarity':
      return {
        ...view,
        groups: groupBy(
          items,
          (c) => (c.kind === 'skin' && c.skin.isBase ? 'base' : (rarityOf(c) ?? 'unknown')),
          (c) => {
            const id = rarityOf(c);
            return c.kind === 'skin' && c.skin.isBase ? 'Base skins' : id === null ? 'Unknown rarity' : (RARITY_LABEL.get(id) ?? id);
          },
        ),
      };
    case 'champion':
      return { ...view, groups: groupBy(items, (c) => (c.kind === 'skin' ? `champion-${c.champion.id}` : 'all'), (c) => (c.kind === 'skin' ? c.champion.name : 'All')) };
    case 'none':
      return { ...view, groups: [{ id: 'all', label: 'Unranked', items }] };
  }
}
