// T07 — Réserve (« Unranked ») : recherche, tri et groupement. Toujours dérivée, jamais stockée :
// réserve = clés éligibles − clés classées. Elle ne modifie jamais les rangs (T08 étape 5).

import { RARITIES } from '../catalog/schema.ts';
import { type ChampionGender, matchesGender } from '../catalog/genders.ts';
import {
  type CardKey,
  type Catalog,
  type Champion,
  type Draft,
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

export interface CardView {
  readonly key: CardKey;
  readonly available: true;
  readonly champion: Champion;
  /** Skin affiché : la carte elle-même, ou en `best` le choix (`choice`), sinon la base. */
  readonly skin: Skin;
  /** `best` : un skin autre que la base est choisi. */
  readonly chosen: boolean;
}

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
  const id = draft.mode === 'best' ? `b:${key}:${draft.choice[key] ?? ''}` : `s:${key}`;
  const hit = cache.get(id);
  if (hit) return hit;
  const view = computeCard(catalog, draft, key);
  cache.set(id, view);
  return view;
}

function computeCard(catalog: Catalog, draft: Draft, key: CardKey): CardView | UnavailableCard {
  const index = indexCatalog(catalog);
  if (draft.mode === 'best') {
    const champion = index.champions.get(key);
    const base = index.baseOf.get(key);
    if (!champion || !base) return { key, available: false };
    const pick = draft.choice[key];
    const chosen = pick === undefined ? undefined : index.skins.get(pick);
    // Un choix inconnu ou d'un autre champion retombe sur la base, sans erreur.
    const skin = chosen?.championId === key && !chosen.isBase ? chosen : base;
    return { key, available: true, champion, skin, chosen: skin !== base };
  }
  const skin = index.skins.get(key);
  const champion = skin ? index.champions.get(skin.championId) : undefined;
  return skin && champion ? { key, available: true, champion, skin, chosen: false } : { key, available: false };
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

export const POOL_SORTS = ['az', 'za', 'skins', 'skin', 'rarity'] as const;
/** A→Z, Z→A (champion), nombre de skins du champion, nom de skin, rareté (T09 étape 5). */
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
const rarityRank = (s: Skin): number => (s.isBase ? BASE_RANK : s.rarityId === null ? UNKNOWN_RANK : (RARITY_RANK.get(s.rarityId) ?? UNKNOWN_RANK));

type Compare = (a: CardView, b: CardView) => number;

function comparator(catalog: Catalog, sort: PoolSort): Compare {
  const index = indexCatalog(catalog);
  const champ: Compare = (a, b) => collator.compare(a.champion.name, b.champion.name);
  // Départage stable et total : champion, puis num (base d'abord), puis clé.
  const tail: Compare = (a, b) => champ(a, b) || a.skin.num - b.skin.num || a.key - b.key;
  switch (sort) {
    case 'az':
      return tail;
    case 'za':
      return (a, b) => -champ(a, b) || a.skin.num - b.skin.num || a.key - b.key;
    case 'skins': {
      const count = (c: CardView): number => index.skinsOf.get(c.champion.id)?.length ?? 0;
      return (a, b) => count(b) - count(a) || tail(a, b);
    }
    case 'skin':
      // Les bases (« Base skin ») ne s'entassent pas sous B : elles viennent après les skins, par champion.
      return (a, b) => Number(a.skin.isBase) - Number(b.skin.isBase) || collator.compare(a.skin.name, b.skin.name) || tail(a, b);
    case 'rarity':
      return (a, b) => rarityRank(a.skin) - rarityRank(b.skin) || tail(a, b);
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
  const { search = '', sort = 'az', group = 'none', rarity = null, gender = null } = options;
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
    if (rarity !== null && (rarity === 'base' ? !card.skin.isBase : card.skin.isBase || card.skin.rarityId !== rarity)) continue;
    if (!matchesGender(card.champion.alias, gender)) continue;
    // Le texte cherchable contient le nom du champion : en `best`, celui du skin affiché suffit.
    if (tokens.length) {
      const hay = haystackOf(catalog, card.skin);
      if (!tokens.every((t) => hay.includes(t))) continue;
    }
    items.push(card);
  }
  items.sort(comparator(catalog, sort));

  const grouping = sort === 'rarity' ? 'rarity' : group === 'champion' && draft.mode !== 'best' ? 'champion' : 'none';
  const view = { grouping, eligible: eligible.length, unranked, matched: items.length } as const;
  if (!items.length) return { ...view, groups: [] };
  switch (grouping) {
    case 'rarity':
      return {
        ...view,
        groups: groupBy(
          items,
          (c) => (c.skin.isBase ? 'base' : (c.skin.rarityId ?? 'unknown')),
          (c) => (c.skin.isBase ? 'Base skins' : c.skin.rarityId === null ? 'Unknown rarity' : (RARITY_LABEL.get(c.skin.rarityId) ?? c.skin.rarityId)),
        ),
      };
    case 'champion':
      return { ...view, groups: groupBy(items, (c) => `champion-${c.champion.id}`, (c) => c.champion.name) };
    case 'none':
      return { ...view, groups: [{ id: 'all', label: 'Unranked', items }] };
  }
}
