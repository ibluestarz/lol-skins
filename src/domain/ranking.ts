// T07 — Opérations sur un brouillon. Toutes pures : elles renvoient un nouveau brouillon,
// ou le même objet si rien ne change (la pile Undo de T11 peut ignorer les non-changements).
//
// Unicité par construction : `place` retire la clé de partout avant de l'insérer, et aucune autre
// opération n'ajoute de clé. Les tests le prouvent sur des suites aléatoires (ranking.test.ts).
// `dedupe` répare un brouillon corrompu à la frontière de chargement (T11) ; il ne sert pas à
// masquer un défaut d'une opération.

import {
  type CardKey,
  type Catalog,
  type ChampionId,
  DEFAULT_TIERS,
  type Draft,
  TIER_COLORS,
  DRAFT_SCHEMA_VERSION,
  type Selection,
  type SkinId,
  type Tier,
  type TierId,
  indexCatalog,
  isSkinKeyed,
} from './model.ts';
import { canonicalize, defaultTitle, draftKey, eligibleFor, type ScopeInput } from './scope.ts';

/** Longueur maximale d'un libellé de rang, en graphèmes (un emoji composé compte pour un). */
export const TIER_LABEL_MAX = 32;
const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' });
const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const TIER_LETTERS = 'S A B C D E F G H I J K L M N O P Q R T U V W X Y Z'.split(' ');

const clamp = (n: number, lo: number, hi: number): number => Math.min(Math.max(n, lo), hi);

function assertIndex(index: number): void {
  if (!Number.isInteger(index)) throw new RangeError(`index must be an integer, got ${index}`);
}

function tierIndex(draft: Draft, tierId: TierId): number {
  const i = draft.tiers.findIndex((t) => t.id === tierId);
  if (i < 0) throw new RangeError(`unknown tier ${tierId}`);
  return i;
}

/** Une clé d'un brouillon `best` est un championId, sinon un skinId (§3 : jamais de mélange). */
function assertKeyFits(draft: Draft, key: CardKey): void {
  const ok = Number.isSafeInteger(key) && (draft.mode === 'best' ? key > 0 && key < 1000 : key >= 1000);
  if (!ok) throw new TypeError(`card key ${key} does not fit a ${draft.mode} draft`);
}

function withSelection(sel: Selection, data: Omit<Draft, 'mode' | 'scope'>): Draft {
  return { ...data, ...sel };
}

// ------------------------------------------------------------------ création

export interface NewDraftOptions {
  readonly title?: string;
  readonly tiers?: readonly Tier[];
}

/** Brouillon vide : aucune carte classée, tout est en réserve (T11 : « aucun classement imposé »). */
export function newDraft(catalog: Catalog, mode: string, scope: ScopeInput = [], options: NewDraftOptions = {}): Draft {
  const sel = canonicalize(catalog, mode, scope);
  return withSelection(sel, {
    schemaVersion: DRAFT_SCHEMA_VERSION,
    catalogVersion: catalog.version,
    title: options.title ?? defaultTitle(catalog, sel),
    tiers: (options.tiers ?? DEFAULT_TIERS).map((t) => ({ ...t, items: [] })),
    choice: {},
  });
}

/**
 * Reset (maquette, `doReset`) : toutes les cartes retournent en réserve. Les rangs (libellés, couleurs, ordre),
 * le titre et les choix de skin sont gardés. Sans carte classée, rien ne change (même objet).
 */
export function reset(draft: Draft): Draft {
  if (draft.tiers.every((t) => t.items.length === 0)) return draft;
  return { ...draft, tiers: draft.tiers.map((t) => (t.items.length ? { ...t, items: [] } : t)) };
}

/** Longueur maximale du titre d'une tier list (maquette : 80 caractères). */
export const TITLE_MAX = 80;

/** Renomme la tier list (champ titre de l'éditeur). Tronqué à 80 caractères ; même objet si rien ne change. */
export function retitle(draft: Draft, title: string): Draft {
  const next = Array.from(title).slice(0, TITLE_MAX).join('');
  return next === draft.title ? draft : { ...draft, title: next };
}

/**
 * Brouillon d'une sélection voisine (T09 : retirer Fizz de Swain + Fizz ouvre `single:50`).
 * La structure des rangs (ids, libellés, couleurs) est gardée. Les cartes classées encore éligibles
 * gardent leur rang et leur ordre, uniquement entre modes par skin (T01 §8) : vers ou depuis `best`,
 * les clés n'ont pas le même sens et rien n'est reporté.
 */
export function carryOver(prev: Draft, catalog: Catalog, mode: string, scope: ScopeInput = []): Draft {
  const sel = canonicalize(catalog, mode, scope);
  if (draftKey(sel) === draftKey(prev)) return prev;
  const carry = isSkinKeyed(prev.mode) && isSkinKeyed(sel.mode);
  const eligible = new Set(carry ? eligibleFor(catalog, sel) : []);
  return withSelection(sel, {
    schemaVersion: DRAFT_SCHEMA_VERSION,
    catalogVersion: catalog.version,
    title: defaultTitle(catalog, sel),
    tiers: prev.tiers.map((t) => ({ ...t, items: t.items.filter((k) => eligible.has(k)) })),
    // best → best a la même clé (renvoyé plus haut) : un choix de skin n'a donc jamais à être reporté.
    choice: {},
  });
}

// ------------------------------------------------------------------ cartes

/** Rang et position d'une carte, ou `null` si elle est en réserve. */
export function locate(draft: Draft, key: CardKey): { readonly tierId: TierId; readonly index: number } | null {
  for (const t of draft.tiers) {
    const index = t.items.indexOf(key);
    if (index >= 0) return { tierId: t.id, index };
  }
  return null;
}

/**
 * Place `key` dans `tierId` à l'index **final** `index` (après retrait de son ancienne place),
 * borné à [0, longueur]. Sans index : en dernier. C'est la sémantique d'`arrayMove` (dnd-kit)
 * et du MoveDialog (« S, 1 of 2 ») : dans [a, b, c, d], `place(a, 2)` donne [b, c, a, d].
 */
export function place(draft: Draft, key: CardKey, tierId: TierId, index?: number): Draft {
  assertKeyFits(draft, key);
  const target = tierIndex(draft, tierId);
  if (index !== undefined) assertIndex(index);
  const from = locate(draft, key);
  const dest = (draft.tiers[target] as Tier).items.filter((k) => k !== key);
  const at = clamp(index ?? dest.length, 0, dest.length);
  if (from?.tierId === tierId && from.index === at) return draft;
  dest.splice(at, 0, key);
  return {
    ...draft,
    tiers: draft.tiers.map((t, i) => {
      if (i === target) return { ...t, items: dest };
      return from?.tierId === t.id ? { ...t, items: t.items.filter((k) => k !== key) } : t;
    }),
  };
}

/** Renvoie la carte en réserve. Sans effet si elle y est déjà. */
export function unrank(draft: Draft, key: CardKey): Draft {
  const from = locate(draft, key);
  if (!from) return draft;
  return { ...draft, tiers: draft.tiers.map((t) => (t.id === from.tierId ? { ...t, items: t.items.filter((k) => k !== key) } : t)) };
}

/**
 * Mode `best` : choisit le skin affiché d'un champion (T10). La base supprime l'entrée.
 * La clé de carte ne change pas, donc le rang et la position non plus (D5).
 */
/**
 * Mode `best` : chaque champion revient à son skin de base (demande du 29/11). Rangs, positions, titre inchangés.
 * Rien à faire (aucun choix, ou un autre mode) : le même brouillon.
 */
export function resetChoices(draft: Draft): Draft {
  if (draft.mode !== 'best' || Object.keys(draft.choice).length === 0) return draft;
  return { ...draft, choice: {} };
}

/** Nombre de champions qui montrent un skin choisi (autre que la base), en mode `best`. */
export const chosenSkinCount = (draft: Draft): number => (draft.mode === 'best' ? Object.keys(draft.choice).length : 0);

export function chooseSkin(draft: Draft, catalog: Catalog, championId: ChampionId, skinId: SkinId): Draft {
  if (draft.mode !== 'best') throw new TypeError(`chooseSkin is only for best drafts, not ${draft.mode}`);
  const skin = indexCatalog(catalog).skins.get(skinId);
  if (skin?.championId !== championId) throw new RangeError(`skin ${skinId} is not a skin of champion ${championId}`);
  const current = draft.choice[championId];
  if (skin.isBase) {
    if (current === undefined) return draft;
    const choice = Object.fromEntries(Object.entries(draft.choice).filter(([id]) => Number(id) !== championId));
    return { ...draft, choice };
  }
  return current === skinId ? draft : { ...draft, choice: { ...draft.choice, [championId]: skinId } };
}

// ------------------------------------------------------------------ rangs

/** Premier `tN` libre, à partir du nombre d'ids distincts + 1 : jamais un id déjà pris. */
function nextTierId(ids: Iterable<TierId>): TierId {
  const used = new Set(ids);
  let n = used.size + 1;
  while (used.has(`t${n}`)) n++;
  return `t${n}`;
}

function normalizeLabel(label: string): string {
  const clean = label.replace(/\s+/g, ' ').trim();
  if (!clean) throw new RangeError('tier label must not be empty');
  return Array.from(graphemes.segment(clean), (s) => s.segment).slice(0, TIER_LABEL_MAX).join('');
}

function normalizeColor(color: string): string {
  if (!HEX_COLOR.test(color)) throw new RangeError(`tier color must be #RRGGBB, got ${color}`);
  return color.toUpperCase();
}

/** Ajoute un rang vide (en dernier par défaut). Libellé : première lettre libre de S, A, B…; couleur : `TIER_COLORS`, en boucle. */
export function addTier(draft: Draft, options: { readonly label?: string; readonly color?: string; readonly index?: number } = {}): Draft {
  if (options.index !== undefined) assertIndex(options.index);
  const usedLabels = new Set(draft.tiers.map((t) => t.label));
  const label = options.label ?? (TIER_LETTERS.find((l) => !usedLabels.has(l)) ?? `Tier ${draft.tiers.length + 1}`);
  const palette = TIER_COLORS[draft.tiers.length % TIER_COLORS.length] as string;
  const tier: Tier = { id: nextTierId(draft.tiers.map((t) => t.id)), label: normalizeLabel(label), color: normalizeColor(options.color ?? palette), items: [] };
  const tiers = [...draft.tiers];
  tiers.splice(clamp(options.index ?? tiers.length, 0, tiers.length), 0, tier);
  return { ...draft, tiers };
}

export function renameTier(draft: Draft, tierId: TierId, label: string): Draft {
  const i = tierIndex(draft, tierId);
  const next = normalizeLabel(label);
  const tier = draft.tiers[i] as Tier;
  return tier.label === next ? draft : { ...draft, tiers: draft.tiers.with(i, { ...tier, label: next }) };
}

export function recolorTier(draft: Draft, tierId: TierId, color: string): Draft {
  const i = tierIndex(draft, tierId);
  const next = normalizeColor(color);
  const tier = draft.tiers[i] as Tier;
  return tier.color === next ? draft : { ...draft, tiers: draft.tiers.with(i, { ...tier, color: next }) };
}

/** Déplace un rang à l'index final `toIndex`, borné (TierMenu : monter = index − 1, descendre = index + 1). */
export function moveTier(draft: Draft, tierId: TierId, toIndex: number): Draft {
  assertIndex(toIndex);
  const from = tierIndex(draft, tierId);
  const to = clamp(toIndex, 0, draft.tiers.length - 1);
  if (from === to) return draft;
  const tiers = [...draft.tiers];
  const [tier] = tiers.splice(from, 1) as [Tier];
  tiers.splice(to, 0, tier);
  return { ...draft, tiers };
}

/** Supprime un rang. Ses cartes retournent en réserve : `freed` les liste dans l'ordre (« N cards will return to Unranked »). */
export function deleteTier(draft: Draft, tierId: TierId): { readonly draft: Draft; readonly freed: readonly CardKey[] } {
  const i = tierIndex(draft, tierId);
  return { draft: { ...draft, tiers: draft.tiers.toSpliced(i, 1) }, freed: (draft.tiers[i] as Tier).items };
}

/**
 * Annule une suppression de rang (toast « Undo », T08) sans écraser ce qui a été fait depuis.
 * Le rang revient à l'index `index` (borné) avec son id, son libellé et sa couleur. Parmi les cartes
 * libérées (`freed`, ordre d'origine), seules celles qui sont encore en réserve y retournent : une carte
 * reclassée ailleurs entre-temps reste où elle est. Si l'id a été repris entre-temps par un nouveau rang
 * (`addTier` réutilise un id libéré), le rang restauré reçoit un id neuf : deux rangs n'ont jamais le même id.
 */
export function restoreTier(draft: Draft, tier: Tier, index: number, freed: readonly CardKey[]): Draft {
  assertIndex(index);
  for (const key of freed) assertKeyFits(draft, key);
  const ids = draft.tiers.map((t) => t.id);
  const id = ids.includes(tier.id) ? nextTierId([...ids, tier.id]) : tier.id;
  const ranked = new Set(rankedKeys(draft));
  const items = [...new Set(freed)].filter((k) => !ranked.has(k));
  const restored: Tier = { id, label: normalizeLabel(tier.label), color: normalizeColor(tier.color), items };
  return { ...draft, tiers: draft.tiers.toSpliced(clamp(index, 0, draft.tiers.length), 0, restored) };
}

// ------------------------------------------------------------------ réparation

export interface DedupeReport {
  readonly draft: Draft;
  /** Occurrences en trop retirées (la première, la plus haute dans le tableau, est gardée). */
  readonly duplicates: readonly CardKey[];
  /** Ids de rang en double, renommés pour rester des clés stables. */
  readonly renamedTiers: readonly { readonly from: TierId; readonly to: TierId }[];
}

/**
 * Répare un brouillon corrompu (stockage, T11) : une clé n'apparaît qu'une fois et chaque rang a un id unique.
 * Renvoie le même brouillon, et des listes vides, s'il est déjà sain.
 */
export function dedupe(draft: Draft): DedupeReport {
  const seen = new Set<CardKey>();
  const ids = new Set<TierId>();
  const duplicates: CardKey[] = [];
  const renamedTiers: { from: TierId; to: TierId }[] = [];
  const tiers: Tier[] = [];
  for (const t of draft.tiers) {
    const items = t.items.filter((k) => {
      if (seen.has(k)) {
        duplicates.push(k);
        return false;
      }
      seen.add(k);
      return true;
    });
    let id = t.id;
    if (ids.has(id)) {
      id = nextTierId([...draft.tiers, ...tiers].map((x) => x.id));
      renamedTiers.push({ from: t.id, to: id });
    }
    ids.add(id);
    tiers.push(items.length === t.items.length && id === t.id ? t : { ...t, id, items });
  }
  if (!duplicates.length && !renamedTiers.length) return { draft, duplicates, renamedTiers };
  return { draft: { ...draft, tiers }, duplicates, renamedTiers };
}

/** Clés classées, du premier rang au dernier. */
export function rankedKeys(draft: Draft): CardKey[] {
  return draft.tiers.flatMap((t) => t.items);
}
