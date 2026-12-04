// T07 — Types du domaine et index du catalogue. TS pur : ni React, ni DOM (tsconfig.node.json).
//
// Les types du catalogue viennent de src/catalog/schema.ts (docs/catalogue.md §8) : ils ne sont
// jamais redéfinis ici. Contrat des modes, des clés et des invariants : docs/regles.md §1, §3, §5.

import type { Collectible, CollectibleType, ReleasesFile } from '../catalog/collectibles.ts';
import type { Catalog as SkinCatalog, Champion, Family, RarityId, Skin } from '../catalog/schema.ts';

export type { Champion, Collectible, CollectibleType, Family, RarityId, Skin };

/**
 * Catalogue des skins et, selon le mode ouvert (T19), les emotes ou les icônes et les dates de sortie. Ces compléments
 * viennent de fichiers à part : absents, ils ne retirent que ce qui dépend d'eux (cartes du mode, tri par date).
 */
export type Catalog = SkinCatalog & {
  readonly collectibles?: { readonly patch: string } & Readonly<Partial<Record<CollectibleType, readonly Collectible[]>>>;
  readonly releases?: ReleasesFile;
};

/** `key` numérique Data Dragon, 0 < id < 1000 (T01 D1, §3). */
export type ChampionId = number;
/** `skinId` Data Dragon entier, ≥ 1000 (T01 §3). */
export type SkinId = number;
/**
 * Clé de carte : `skinId` dans les modes par skin, `championId` en mode `best` (T01 §3, D5), ID de l'objet en mode
 * `emotes`, `icons` ou `items` (T19, T22 : clé tirée du nom de l'objet). Le mode, dans la clé de brouillon, donne le type : le même ID existe dans les deux.
 */
export type CardKey = number;
/** Identifiant figé de famille (`scripts/family-map.json`, T06). */
export type FamilyId = string;
export type TierId = string;

/** Les neuf modes (docs/regles.md §1). Identifiants figés : les clés de brouillon en dépendent. */
export const MODE_IDS = ['full', 'best', 'lines', 'single', 'multi', 'rarity', 'emotes', 'icons', 'items'] as const;
export type ModeId = (typeof MODE_IDS)[number];

/** Nom affiché de chaque mode (colonne « Mode (UI) » du contrat). */
export const MODE_TITLES: Readonly<Record<ModeId, string>> = {
  full: 'Full Collection',
  best: 'Best Skin per Champion',
  lines: 'Skin Lines',
  single: 'Single Champion',
  multi: 'Selected Champions',
  rarity: 'Skin Rarity',
  emotes: 'Emotes',
  icons: 'Summoner Icons',
  items: 'Items',
};

/** Modes d'objets (T19) et type de leurs cartes. `null` : mode de skins. */
export const collectibleTypeOf = (mode: ModeId): CollectibleType | null =>
  mode === 'emotes' ? 'emote' : mode === 'icons' ? 'icon' : mode === 'items' ? 'item' : null;

/** Modes sans périmètre : une seule clé de brouillon (`full:all`), ouverts directement dans l'éditeur. */
export type UnscopedMode = 'full' | 'best' | 'emotes' | 'icons' | 'items';
export const isUnscoped = (mode: ModeId): mode is UnscopedMode => mode === 'full' || mode === 'best' || collectibleTypeOf(mode) !== null;

/** La clé est-elle du bon espace pour ce mode (§3) ? */
export const keyFits = (mode: ModeId, key: CardKey): boolean =>
  Number.isSafeInteger(key) && (collectibleTypeOf(mode) ? key >= 0 : mode === 'best' ? key > 0 && key < 1000 : key >= 1000);

export const isModeId = (value: unknown): value is ModeId =>
  typeof value === 'string' && (MODE_IDS as readonly string[]).includes(value);

/** Modes dont la clé de carte est le `skinId` : `carryOver` ne reporte des rangs qu'entre eux (T01 §8). */
export const isSkinKeyed = (mode: ModeId): boolean => mode !== 'best' && collectibleTypeOf(mode) === null;

/**
 * Périmètre canonique, discriminé par mode (docs/regles.md §5.2) : dédoublonné, validé, trié.
 * Ne se construit que par `canonicalize` / `tryCanonicalize` (scope.ts).
 */
export type Selection =
  | { readonly mode: UnscopedMode; readonly scope: readonly [] }
  | { readonly mode: 'single'; readonly scope: readonly [ChampionId] }
  | { readonly mode: 'multi'; readonly scope: readonly ChampionId[] }
  | { readonly mode: 'lines'; readonly scope: readonly FamilyId[] }
  | { readonly mode: 'rarity'; readonly scope: readonly RarityId[] };

export interface Tier {
  /** Stable pour toute la vie du rang : clé React et cible de dépôt (dnd-kit). */
  readonly id: TierId;
  readonly label: string;
  /** `#RRGGBB` en majuscules. */
  readonly color: string;
  /** Ordre d'affichage ; une clé n'apparaît qu'une fois dans tout le brouillon. */
  readonly items: readonly CardKey[];
}

/** Version du format de brouillon (migrations T11). */
export const DRAFT_SCHEMA_VERSION = 1;

export interface DraftData {
  readonly schemaVersion: typeof DRAFT_SCHEMA_VERSION;
  /** Version Data Dragon du catalogue sur lequel les clés ont été vérifiées (migration T11). Hors clé (D8). */
  readonly catalogVersion: string;
  readonly title: string;
  readonly tiers: readonly Tier[];
  /** Mode `best` seulement : skin affiché par champion. Absent = base. Toujours `{}` ailleurs. */
  readonly choice: Readonly<Partial<Record<ChampionId, SkinId>>>;
}

/**
 * Brouillon. Immuable : chaque opération renvoie un nouvel objet, ou le même si rien ne change.
 * La réserve (« Unranked ») n'est jamais stockée : c'est `eligibleKeys` moins les clés classées.
 * La clé de brouillon n'est pas stockée non plus : `draftKey(draft)` la dérive du périmètre.
 */
export type Draft = Selection & DraftData;

/** Rangs d'un brouillon neuf. Couleurs : design/claude/design.md, « Étiquettes de rang ». */
export const DEFAULT_TIERS: readonly Tier[] = [
  { id: 't1', label: 'S', color: '#E9A07A', items: [] },
  { id: 't2', label: 'A', color: '#E6C36A', items: [] },
  { id: 't3', label: 'B', color: '#B6D58F', items: [] },
  { id: 't4', label: 'C', color: '#86C8DA', items: [] },
  { id: 't5', label: 'D', color: '#B4ACE3', items: [] },
];

/**
 * Les 8 couleurs proposées par le TierMenu (T08). Les 5 premières sont celles de `DEFAULT_TIERS`
 * (design.md) ; rose, menthe et pierre complètent la palette (décision T08 C6). Toutes gardent un
 * contraste ≥ 4,5:1 avec l'encre #0A1428 de la lettre de rang (vérifié par model.test.ts).
 */
export const TIER_COLORS: readonly string[] = [
  ...DEFAULT_TIERS.map((t) => t.color),
  '#E6A3C8',
  '#8ED6B8',
  '#C9C1B1',
];

/** Encre de la lettre de rang, posée sur la couleur de l'étiquette dans les deux thèmes. */
export const TIER_INK = '#0A1428';

/** Accès O(1) au catalogue, calculé une fois par objet catalogue (WeakMap). */
export interface CatalogIndex {
  readonly catalog: Catalog;
  readonly champions: ReadonlyMap<ChampionId, Champion>;
  readonly skins: ReadonlyMap<SkinId, Skin>;
  /** Skins d'un champion, base comprise, triés par `num`. */
  readonly skinsOf: ReadonlyMap<ChampionId, readonly Skin[]>;
  readonly baseOf: ReadonlyMap<ChampionId, Skin>;
  readonly families: ReadonlyMap<FamilyId, Family>;
  /** Emotes ou icônes du mode ouvert, par ID (T19) ; un espace d'ID par type. */
  readonly collectibles: Readonly<Record<CollectibleType, ReadonlyMap<CardKey, Collectible>>>;
}

const indexes = new WeakMap<Catalog, CatalogIndex>();

export function indexCatalog(catalog: Catalog): CatalogIndex {
  const cached = indexes.get(catalog);
  if (cached) return cached;
  const skinsOf = new Map<ChampionId, Skin[]>();
  const baseOf = new Map<ChampionId, Skin>();
  for (const skin of catalog.skins) {
    const list = skinsOf.get(skin.championId);
    if (list) list.push(skin);
    else skinsOf.set(skin.championId, [skin]);
    if (skin.isBase) baseOf.set(skin.championId, skin);
  }
  // L'ordre par `num` est explicite : la relation skinId = championId × 1000 + num n'est jamais utilisée pour déduire (T01 §3).
  for (const list of skinsOf.values()) list.sort((a, b) => a.num - b.num);
  const index: CatalogIndex = {
    catalog,
    champions: new Map(catalog.champions.map((c) => [c.id, c])),
    skins: new Map(catalog.skins.map((s) => [s.id, s])),
    skinsOf,
    baseOf,
    families: new Map(catalog.families.map((f) => [f.id, f])),
    collectibles: {
      emote: new Map(catalog.collectibles?.emote?.map((c) => [c.id, c])),
      icon: new Map(catalog.collectibles?.icon?.map((c) => [c.id, c])),
      item: new Map(catalog.collectibles?.item?.map((c) => [c.id, c])),
    },
  };
  indexes.set(catalog, index);
  return index;
}

/** Comparaison par point de code, indépendante de la locale (T01 D7). */
export const byCodePoint = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
