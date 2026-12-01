// T09 — Modèle pur des sélecteurs (Skin Lines, Single Champion, Selected Champions, Skin Rarity) :
// lignes proposées, recherche, sélection et validité, aperçu. TS pur (tsconfig.node.json, vitest).

import { RARITIES } from '../catalog/schema.ts';
import { decodeScope } from '../app/scopeUrl.ts';
import {
  type Catalog,
  type SkinCardView,
  type Champion,
  type FamilyId,
  indexCatalog,
  newDraft,
  norm,
  parseDraftKey,
  pool,
  queryTokens,
  type RarityId,
  type ScopeIssue,
  scopeStats,
  type Selection,
  type Skin,
  tryCanonicalize,
} from '../domain/index.ts';

export type SelectorMode = 'lines' | 'single' | 'multi' | 'rarity';
export type SelectorId = string | number;

export const isSelectorMode = (mode: string): mode is SelectorMode =>
  mode === 'lines' || mode === 'single' || mode === 'multi' || mode === 'rarity';

export interface SelectorRow {
  readonly id: SelectorId;
  readonly label: string;
  /** Maquette : « 27 champions · 39 skins » (gammes), « 3 skins · 3 champions » (raretés), « 14 skins » (champions). */
  readonly meta: string;
  /** Texte cherchable, normalisé (`norm`). */
  readonly hay: string;
  /** Famille sous le seuil, proposée parce qu'un brouillon l'utilise (T01 D10). */
  readonly belowThreshold?: boolean;
  readonly rarity?: RarityId;
  /** Champion et sa base, pour la vignette (loading screen recadré). */
  readonly champion?: Champion;
  readonly base?: Skin;
}

/** Nombres sans séparateur de milliers, comme la maquette (« 1006 skins », « 2140 cards »). */
const fmt = (n: number): string => String(n);
const plural = (n: number, one: string, many = `${one}s`): string => `${fmt(n)} ${n === 1 ? one : many}`;
/** « N skins · M champions » (T09 étape 2). */
export const statsLabel = (skins: number, champions: number): string => `${plural(skins, 'skin')} · ${plural(champions, 'champion')}`;

const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true });
const rowCache = new WeakMap<Catalog, Map<string, readonly SelectorRow[]>>();

/** Familles utilisées par des brouillons existants (clés `lines:…`), pour les proposer même sous le seuil. */
export function familiesOfDrafts(keys: Iterable<string>): FamilyId[] {
  const out = new Set<FamilyId>();
  for (const key of keys) {
    const parsed = parseDraftKey(key);
    if (parsed?.mode === 'lines') for (const f of parsed.scope) out.add(String(f));
  }
  return [...out];
}

/**
 * Lignes du sélecteur (maquette : Skin Lines / Skin Rarity / Selected Champions selector). Skin Lines : familles
 * proposées (`listed`, au-dessus du seuil ou épinglées) plus `extraFamilies` (brouillons existants, périmètre
 * de l'URL), de la plus large (nombre de champions) à la plus étroite. Champions : par nom. Raretés : de
 * Transcendent à Standard, sans celles qui n'ont aucun skin.
 */
export function selectorRows(catalog: Catalog, mode: SelectorMode, extraFamilies: Iterable<FamilyId> = []): readonly SelectorRow[] {
  const extra = mode === 'lines' ? [...new Set(extraFamilies)].sort() : [];
  const cacheKey = `${mode}:${extra.join('+')}`;
  let cache = rowCache.get(catalog);
  if (!cache) rowCache.set(catalog, (cache = new Map<string, readonly SelectorRow[]>()));
  const hit = cache.get(cacheKey);
  if (hit) return hit;

  const index = indexCatalog(catalog);
  let rows: SelectorRow[];
  switch (mode) {
    case 'lines': {
      const wanted = new Set(extra);
      rows = catalog.families
        .filter((f) => f.listed || wanted.has(f.id))
        .map((f) => ({
          id: f.id,
          label: f.name,
          meta: `${plural(f.championCount, 'champion')} · ${plural(f.skinCount, 'skin')}`,
          champions: f.championCount,
          hay: [norm(f.name), norm(f.id)].join(' '),
          ...(f.listed ? {} : { belowThreshold: true }),
        }))
        .sort((a, b) => b.champions - a.champions || collator.compare(a.label, b.label) || (a.id < b.id ? -1 : 1))
        .map(({ id, label, meta, hay, belowThreshold }) => ({ id, label, meta, hay, ...(belowThreshold ? { belowThreshold } : {}) }));
      break;
    }
    case 'single':
    case 'multi':
      rows = catalog.champions
        .map((c) => {
          const base = index.baseOf.get(c.id);
          return {
            id: c.id,
            label: c.name,
            meta: plural(index.skinsOf.get(c.id)?.length ?? 0, 'skin'),
            hay: [norm(c.name), norm(c.alias)].join(' '),
            champion: c,
            ...(base ? { base } : {}),
          };
        })
        .sort((a, b) => collator.compare(a.label, b.label) || a.id - b.id);
      break;
    case 'rarity':
      rows = RARITIES.map((r) => ({ r, s: scopeStats(catalog, { mode: 'rarity', scope: [r.id] }) }))
        .filter(({ s }) => s.cards > 0)
        .map(({ r, s }) => ({ id: r.id, label: r.label, meta: statsLabel(s.cards, s.champions), hay: norm(r.label), rarity: r.id }));
      break;
  }
  const frozen = Object.freeze(rows);
  cache.set(cacheKey, frozen);
  return frozen;
}

/** Recherche du sélecteur : insensible aux accents, à la casse et à la ponctuation (« KDA » → K/DA), tous les mots requis. */
export function filterRows(rows: readonly SelectorRow[], query: string): readonly SelectorRow[] {
  const tokens = queryTokens(query);
  if (!tokens.length) return rows;
  return rows.filter((r) => tokens.every((t) => r.hay.includes(t)));
}

/** Coche ou décoche. Single : un seul choix (radio). */
export function toggle(mode: SelectorMode, picked: readonly SelectorId[], id: SelectorId): SelectorId[] {
  if (mode === 'single') return [id];
  return picked.includes(id) ? picked.filter((p) => p !== id) : [...picked, id];
}

export type PickResult =
  | { readonly ok: true; readonly selection: Selection }
  | { readonly ok: false; readonly issue: ScopeIssue };

/**
 * Sélection canonique des identifiants cochés. Selected Champions à un seul champion donne `single` (D2) :
 * le CTA ouvre alors la liste Single Champion de ce champion.
 */
export function resolvePick(catalog: Catalog, mode: SelectorMode, picked: readonly SelectorId[]): PickResult {
  const result = tryCanonicalize(catalog, mode, picked);
  return result.ok ? { ok: true, selection: result.value } : { ok: false, issue: result.issue };
}

/**
 * Identifiants pré-cochés depuis `?scope=` (« Edit… » de l'éditeur). Les identifiants inconnus sont ignorés ;
 * en Single, seul le premier champion est gardé.
 */
export function initialPick(catalog: Catalog, mode: SelectorMode, scopeParam: string | undefined): SelectorId[] {
  if (scopeParam === undefined) return [];
  const asMode = mode === 'single' ? 'multi' : mode;
  const parts = scopeParam.split('+').filter(Boolean);
  const ids: SelectorId[] = [];
  for (const part of parts) {
    const r = decodeScope(catalog, asMode, part);
    const id = r.ok ? r.selection.scope[0] : undefined;
    if (id !== undefined && !ids.includes(id)) ids.push(id);
  }
  return mode === 'single' ? ids.slice(0, 1) : ids;
}

/** Aperçu du sélecteur (maquette : 16 vignettes) : les `n` premières cartes, par champion puis par numéro de skin. */
export function previewOf(catalog: Catalog, sel: Selection, n = 16): readonly SkinCardView[] {
  const view = pool(newDraft(catalog, sel.mode, sel.scope), catalog, { sort: 'az' });
  const out: SkinCardView[] = [];
  for (const g of view.groups) {
    for (const c of g.items) {
      if (out.length >= n) return out;
      if (c.kind === 'skin') out.push(c);
    }
  }
  return out;
}
