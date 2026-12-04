// T09 — Périmètre dans l'URL (docs/regles.md D1, §5.3, §8) : `/edit/multi/Fizz+Swain`.
// L'URL porte des identifiants lisibles (alias Data Dragon pour les champions, identifiants de famille et
// de rareté), convertis ici, à la frontière du routage, avant `draftKey` (qui reste numérique : `multi:50+105`).
// Une seule URL canonique par brouillon : la page d'édition redirige toute autre écriture vers elle.
// TS pur, sans DOM (vérifié par tsconfig.node.json, couvert par vitest).

import {
  byCodePoint,
  type Catalog,
  type ChampionId,
  indexCatalog,
  type ModeId,
  norm,
  type ScopeInput,
  type ScopeIssue,
  type Selection,
  tryCanonicalize,
} from '../domain/index.ts';

/** Séparateur des identifiants dans le segment d'URL (absent de tout alias, slug ou identifiant). */
export const SCOPE_SEPARATOR = '+';

const lookups = new WeakMap<Catalog, Map<string, ChampionId>>();

/** Alias, nom normalisé ou `key` numérique → `championId`. Insensible à la casse : `fizz`, `Fizz`, `105`, `wukong`. */
function championLookup(catalog: Catalog): Map<string, ChampionId> {
  let map = lookups.get(catalog);
  if (map) return map;
  map = new Map();
  for (const c of catalog.champions) map.set(norm(c.name), c.id);
  // Les alias l'emportent sur les noms en cas de collision (aucune en 16.23) : posés en dernier.
  for (const c of catalog.champions) map.set(c.alias.toLowerCase(), c.id);
  lookups.set(catalog, map);
  return map;
}

/**
 * Segment d'URL canonique d'une sélection canonique : alias triés par point de code pour les champions
 * (`Fizz+Swain`), identifiants déjà canoniques pour les familles et raretés. `undefined` pour full et best.
 */
export function scopeSegment(catalog: Catalog, sel: Selection): string | undefined {
  switch (sel.mode) {
    case 'full':
    case 'best':
    case 'emotes':
    case 'icons':
    case 'items':
      return undefined;
    case 'single':
    case 'multi': {
      const { champions } = indexCatalog(catalog);
      return sel.scope
        .map((id) => champions.get(id)?.alias ?? String(id))
        .sort(byCodePoint)
        .join(SCOPE_SEPARATOR);
    }
    case 'lines':
    case 'rarity':
      return sel.scope.join(SCOPE_SEPARATOR);
  }
}

/** `/edit/<mode>` ou `/edit/<mode>/<segment>`. */
export function editPath(catalog: Catalog, sel: Selection): string {
  const segment = scopeSegment(catalog, sel);
  return segment === undefined ? `/edit/${sel.mode}` : `/edit/${sel.mode}/${segment}`;
}

/**
 * `/select/<mode>`, pré-rempli par `?scope=<segment>` (« Edit… » de l'éditeur, retour arrière, rechargement).
 * Le `+` reste littéral : `readScopeParam` le relit tel quel.
 */
export function selectPath(mode: ModeId, catalog?: Catalog, sel?: Selection): string {
  const segment = catalog && sel ? scopeSegment(catalog, sel) : undefined;
  return segment ? `/select/${mode}?scope=${segment}` : `/select/${mode}`;
}

/**
 * Lit `scope` dans une chaîne de requête brute. `URLSearchParams` décode `+` en espace : les identifiants
 * ne contiennent jamais d'espace, donc un espace redevient `+`.
 */
export function readScopeParam(search: string): string | undefined {
  const raw = new URLSearchParams(search).get('scope');
  if (raw === null) return undefined;
  const value = raw.replace(/ /g, SCOPE_SEPARATOR).trim();
  return value === '' ? undefined : value;
}

export type DecodedScope =
  | { readonly ok: true; readonly selection: Selection; readonly path: string }
  | { readonly ok: false; readonly issue: ScopeIssue | { readonly code: 'malformed' } };

/** Identifiants bruts d'un segment, avant canonisation. */
function splitSegment(segment: string): string[] | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(segment);
  } catch {
    return null;
  }
  return decoded
    .split(SCOPE_SEPARATOR)
    .map((p) => p.trim())
    .filter(Boolean);
}

/**
 * Segment d'URL → sélection canonique et chemin canonique. Accepte toutes les écritures (casse, ordre,
 * doublons, `key` numériques, noms comme « wukong ») ; la page compare `path` à l'URL et redirige.
 * Un identifiant inconnu donne `unknown-ids` (jamais d'exception). `multi` à un champion → `single` (D2).
 */
export function decodeScope(catalog: Catalog, mode: ModeId, segment: string | undefined): DecodedScope {
  const parts = segment === undefined ? [] : splitSegment(segment);
  if (parts === null) return { ok: false, issue: { code: 'malformed' } };
  let input: ScopeInput = parts;
  if (mode === 'single' || mode === 'multi') {
    const lookup = championLookup(catalog);
    // Inconnu : la chaîne brute est passée telle quelle, et `tryCanonicalize` la signale dans `unknown`.
    input = parts.map((p) => lookup.get(p.toLowerCase()) ?? lookup.get(norm(p)) ?? p);
  } else if (mode === 'lines' || mode === 'rarity') {
    input = parts.map((p) => p.toLowerCase());
  }
  const result = tryCanonicalize(catalog, mode, input);
  if (!result.ok) return { ok: false, issue: result.issue };
  return { ok: true, selection: result.value, path: editPath(catalog, result.value) };
}
