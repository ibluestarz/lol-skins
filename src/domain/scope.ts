// T07 — Périmètres et clés de brouillon : portage TypeScript de scripts/rules-examples.mjs
// (`canonicalize`, `draftKey`, `eligibleKeys`, `DRAFT_KEY_RE`), contrat docs/regles.md §1, §5.

import { RARITIES, RARITY_IDS } from '../catalog/schema.ts';
import {
  type CardKey,
  type Catalog,
  type ChampionId,
  type FamilyId,
  type ModeId,
  type RarityId,
  type Selection,
  type UnscopedMode,
  byCodePoint,
  collectibleTypeOf,
  indexCatalog,
  isModeId,
  isUnscoped,
  MODE_TITLES,
} from './model.ts';

/** Grammaire de la clé de brouillon (§5.1) : celle de la référence T01, plus `emotes:all`, `icons:all` (T19) et `items:all` (T22). */
export const DRAFT_KEY_RE =
  /^(?:(?:full|best|emotes|icons|items):all|single:[1-9]\d*|multi:[1-9]\d*(?:\+[1-9]\d*)+|(?:lines|rarity):[a-z0-9]+(?:-[a-z0-9]+)*(?:\+[a-z0-9]+(?:-[a-z0-9]+)*)*)$/;

/** Périmètre brut (sélecteur, URL convertie, stockage) : pas encore dédoublonné ni validé. */
export type ScopeInput = readonly (number | string)[];

export type ScopeIssue =
  | { readonly code: 'unknown-mode'; readonly mode: string }
  | { readonly code: 'scope-not-allowed'; readonly mode: UnscopedMode }
  | { readonly code: 'empty'; readonly mode: 'single' | 'multi' | 'lines' | 'rarity' }
  | { readonly code: 'single-arity'; readonly count: number }
  | { readonly code: 'unknown-ids'; readonly mode: 'single' | 'multi' | 'lines' | 'rarity'; readonly unknown: ScopeInput };

export type ScopeResult = { readonly ok: true; readonly value: Selection } | { readonly ok: false; readonly issue: ScopeIssue };

export class ScopeError extends Error {
  override readonly name = 'ScopeError';
  readonly issue: ScopeIssue;
  constructor(issue: ScopeIssue) {
    super(describeIssue(issue));
    this.issue = issue;
  }
}

function describeIssue(issue: ScopeIssue): string {
  switch (issue.code) {
    case 'unknown-mode':
      return `unknown mode "${issue.mode}"`;
    case 'scope-not-allowed':
      return `${issue.mode} takes no scope`;
    case 'empty':
      return `${issue.mode} needs at least one ${issue.mode === 'lines' ? 'family' : issue.mode === 'rarity' ? 'rarity' : 'champion'}`;
    case 'single-arity':
      return `single needs exactly one champion, got ${issue.count}`;
    case 'unknown-ids':
      return `${issue.mode}: unknown ${issue.unknown.map(String).join(', ')}`;
  }
}

const RARITY_SET: ReadonlySet<string> = new Set(RARITY_IDS);
const CHAMPION_ID_STRING = /^[1-9]\d*$/;

/** Entier strictement positif, ou sa forme décimale canonique (`"105"`) ; sinon `null`. */
function toChampionId(value: number | string): ChampionId | null {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0 ? value : null;
  return CHAMPION_ID_STRING.test(value) ? Number(value) : null;
}

/**
 * Canonisation sans exception (§5.2) : dédoublonner, valider, trier, puis `multi` à un champion → `single`.
 * Pour le chargement (T11) : un identifiant inconnu donne `unknown-ids` avec la liste, jamais une exception.
 * D10 : `lines` accepte toutes les familles connues du catalogue, proposées ou non.
 */
export function tryCanonicalize(catalog: Catalog, mode: string, scope: ScopeInput = []): ScopeResult {
  const fail = (issue: ScopeIssue): ScopeResult => ({ ok: false, issue });
  if (!isModeId(mode)) return fail({ code: 'unknown-mode', mode });
  const index = indexCatalog(catalog);
  switch (mode) {
    case 'full':
    case 'best':
    case 'emotes':
    case 'icons':
    case 'items':
      return scope.length ? fail({ code: 'scope-not-allowed', mode }) : { ok: true, value: { mode, scope: [] } };
    case 'single':
    case 'multi': {
      if (!scope.length) return fail({ code: 'empty', mode });
      const ids = new Set<ChampionId>();
      const unknown: (number | string)[] = [];
      for (const raw of scope) {
        const id = toChampionId(raw);
        if (id !== null && index.champions.has(id)) ids.add(id);
        else unknown.push(raw);
      }
      if (unknown.length) return fail({ code: 'unknown-ids', mode, unknown: [...new Set(unknown)] });
      const sorted = [...ids].sort((a, b) => a - b);
      if (mode === 'single' && sorted.length !== 1) return fail({ code: 'single-arity', count: sorted.length });
      const [first, ...rest] = sorted as [ChampionId, ...ChampionId[]];
      return { ok: true, value: rest.length ? { mode: 'multi', scope: sorted } : { mode: 'single', scope: [first] } };
    }
    case 'lines':
    case 'rarity': {
      if (!scope.length) return fail({ code: 'empty', mode });
      const known = (v: number | string): v is string =>
        typeof v === 'string' && (mode === 'lines' ? index.families.has(v) : RARITY_SET.has(v));
      const unknown = [...new Set(scope.filter((v) => !known(v)))];
      if (unknown.length) return fail({ code: 'unknown-ids', mode, unknown });
      const sorted = [...new Set(scope as readonly string[])].sort(byCodePoint);
      return { ok: true, value: mode === 'lines' ? { mode, scope: sorted } : { mode, scope: sorted as RarityId[] } };
    }
  }
}

/** Comme `tryCanonicalize`, mais lève `ScopeError` : périmètre invalide = jamais de clé (§5.2). */
export function canonicalize(catalog: Catalog, mode: string, scope: ScopeInput = []): Selection {
  const result = tryCanonicalize(catalog, mode, scope);
  if (!result.ok) throw new ScopeError(result.issue);
  return result.value;
}

/** Vrai si la sélection est déjà sous forme canonique (sans consulter le catalogue). */
function isCanonicalShape(sel: Selection): boolean {
  const s: readonly (number | string)[] = sel.scope;
  switch (sel.mode) {
    case 'full':
    case 'best':
    case 'emotes':
    case 'icons':
    case 'items':
      return s.length === 0;
    case 'single':
      return s.length === 1;
    case 'multi':
      return s.length >= 2 && sel.scope.every((v, i) => i === 0 || (sel.scope[i - 1] as number) < v);
    case 'lines':
    case 'rarity':
      return s.length >= 1 && (sel.scope as readonly string[]).every((v, i, a) => i === 0 || byCodePoint(a[i - 1] as string, v) < 0);
  }
}

/**
 * Clé de brouillon `mode:scope` (§5). Sans catalogue : la sélection doit venir de `canonicalize`.
 * Une sélection non canonique (non triée, en double, `multi` à un champion) lève une erreur au lieu
 * de produire une clé divergente.
 */
export function draftKey(sel: Selection): string {
  if (!isCanonicalShape(sel)) throw new TypeError(`non-canonical selection ${sel.mode}:${sel.scope.join('+')}`);
  const key = `${sel.mode}:${sel.scope.length ? sel.scope.join('+') : 'all'}`;
  if (!DRAFT_KEY_RE.test(key)) throw new TypeError(`draft key outside the grammar: ${key}`);
  return key;
}

/** Lecture syntaxique d'une clé stockée (T11), sans catalogue. À valider ensuite par `tryCanonicalize`. */
export function parseDraftKey(key: string): { readonly mode: ModeId; readonly scope: ScopeInput } | null {
  if (!DRAFT_KEY_RE.test(key)) return null;
  const sep = key.indexOf(':');
  const mode = key.slice(0, sep) as ModeId;
  const rest = key.slice(sep + 1);
  if (isUnscoped(mode)) return { mode, scope: [] };
  const parts = rest.split('+');
  return { mode, scope: mode === 'single' || mode === 'multi' ? parts.map(Number) : parts };
}

// ------------------------------------------------------------------ éligibilité

const ELIGIBLE_CACHE_SIZE = 64;
const eligibleCache = new WeakMap<Catalog, Map<string, readonly CardKey[]>>();

/** Clés éligibles d'une sélection canonique (§1), triées par clé croissante, mémoïsées par catalogue. */
export function eligibleFor(catalog: Catalog, sel: Selection): readonly CardKey[] {
  const key = draftKey(sel);
  let cache = eligibleCache.get(catalog);
  if (!cache) eligibleCache.set(catalog, (cache = new Map<string, readonly CardKey[]>()));
  const hit = cache.get(key);
  if (hit) return hit;

  const pick = (pred: (s: Catalog['skins'][number]) => boolean): CardKey[] => catalog.skins.filter(pred).map((s) => s.id);
  let keys: CardKey[];
  switch (sel.mode) {
    case 'full':
      keys = pick(() => true);
      break;
    case 'best':
      keys = catalog.champions.map((c) => c.id);
      break;
    case 'emotes':
      keys = (catalog.collectibles?.emote ?? []).map((c) => c.id);
      break;
    case 'icons':
      keys = (catalog.collectibles?.icon ?? []).map((c) => c.id);
      break;
    case 'items':
      keys = (catalog.collectibles?.item ?? []).map((c) => c.id);
      break;
    case 'single':
    case 'multi': {
      const set = new Set<ChampionId>(sel.scope);
      keys = pick((s) => set.has(s.championId));
      break;
    }
    case 'lines': {
      const set = new Set<FamilyId>(sel.scope);
      // D9 : une base n'a aucune famille (validé par T06) ; on l'exclut quand même explicitement.
      keys = pick((s) => !s.isBase && s.familyIds.some((f) => set.has(f)));
      break;
    }
    case 'rarity': {
      const set = new Set<string>(sel.scope);
      keys = pick((s) => !s.isBase && s.rarityId !== null && set.has(s.rarityId));
      break;
    }
  }
  // Le catalogue est trié par id (T05, règle 6) ; on trie quand même pour ne pas dépendre de l'entrée.
  keys.sort((a, b) => a - b);
  const frozen = Object.freeze(keys);
  if (cache.size >= ELIGIBLE_CACHE_SIZE) cache.delete(cache.keys().next().value as string);
  cache.set(key, frozen);
  return frozen;
}

/** Clés de carte éligibles (§1), triées par clé croissante. Lève `ScopeError` si le périmètre est invalide. */
export function eligibleKeys(catalog: Catalog, mode: string, scope: ScopeInput = []): readonly CardKey[] {
  return eligibleFor(catalog, canonicalize(catalog, mode, scope));
}

export interface ScopeStats {
  readonly cards: number;
  readonly champions: number;
  readonly bases: number;
}

/** Compteur « N skins · M champions » du sélecteur (T09) et colonnes du §6. En `best`, `bases` vaut 0 (cartes = champions). */
export function scopeStats(catalog: Catalog, sel: Selection): ScopeStats {
  const keys = eligibleFor(catalog, sel);
  if (sel.mode === 'best') return { cards: keys.length, champions: keys.length, bases: 0 };
  if (collectibleTypeOf(sel.mode)) return { cards: keys.length, champions: 0, bases: 0 };
  const { skins } = indexCatalog(catalog);
  const champions = new Set<ChampionId>();
  let bases = 0;
  for (const k of keys) {
    const s = skins.get(k);
    if (!s) continue;
    champions.add(s.championId);
    if (s.isBase) bases++;
  }
  return { cards: keys.length, champions: champions.size, bases };
}

/**
 * Titre par défaut d'un brouillon (maquette, `defaultTitle`) : « My Full Collection », « My Best Skin per Champion »,
 * « Fizz skins », « Fizz + Swain » (champions par nom), « PROJECT + Star Guardian », « Ultimate + Mythic skins »
 * (raretés dans l'ordre d'affichage §4, de la plus haute à la plus basse).
 */
export function defaultTitle(catalog: Catalog, sel: Selection): string {
  const index = indexCatalog(catalog);
  switch (sel.mode) {
    case 'full':
    case 'best':
    case 'emotes':
    case 'icons':
    case 'items':
      return `My ${MODE_TITLES[sel.mode]}`;
    case 'single':
      return `${index.champions.get(sel.scope[0])?.name ?? String(sel.scope[0])} skins`;
    case 'multi':
      return sel.scope
        .map((id) => index.champions.get(id)?.name ?? String(id))
        .sort((a, b) => TITLE_COLLATOR.compare(a, b))
        .join(' + ');
    case 'lines':
      return sel.scope.map((id) => index.families.get(id)?.name ?? id).join(' + ');
    case 'rarity': {
      const chosen = new Set<string>(sel.scope);
      return `${RARITIES.filter((r) => chosen.has(r.id))
        .map((r) => r.label)
        .join(' + ')} skins`;
    }
  }
}

/** Tri des noms de champion d'un titre : affichage seulement, la clé reste numérique (D7). */
const TITLE_COLLATOR = new Intl.Collator('en', { sensitivity: 'base' });
