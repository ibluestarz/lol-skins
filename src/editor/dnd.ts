// T08 — Glisser-déposer : correspondance entre les identifiants dnd-kit et le brouillon.
// TS pur, sans DOM ni React (vérifié aussi par tsconfig.node.json) : tout déplacement passe par
// `place` et `unrank` du domaine, jamais par une copie locale des règles.

import { type CardKey, type Draft, locate, place, type TierId, unrank } from '../domain/index.ts';

/** Identifiant dnd-kit (`UniqueIdentifier`), sans dépendre de ses types (qui tirent le DOM). */
export type DndId = string | number;

export const POOL_DND_ID = 'pool';
export const cardDndId = (key: CardKey): string => `card:${key}`;
export const tierDndId = (tierId: TierId): string => `tier:${tierId}`;

export type DndTarget =
  | { readonly kind: 'card'; readonly key: CardKey }
  | { readonly kind: 'tier'; readonly tierId: TierId }
  | { readonly kind: 'pool' };

export function parseDndId(id: DndId | null | undefined): DndTarget | null {
  if (typeof id !== 'string') return null;
  if (id === POOL_DND_ID) return { kind: 'pool' };
  if (id.startsWith('tier:') && id.length > 5) return { kind: 'tier', tierId: id.slice(5) };
  const m = /^card:(\d+)$/.exec(id);
  return m ? { kind: 'card', key: Number(m[1]) } : null;
}

/** Conteneur d'une carte : son rang, ou la réserve. */
export type Container = { readonly kind: 'tier'; readonly tierId: TierId } | { readonly kind: 'pool' };

export function containerOf(draft: Draft, key: CardKey): Container {
  const at = locate(draft, key);
  return at ? { kind: 'tier', tierId: at.tierId } : { kind: 'pool' };
}

/** Conteneur visé par une cible de dépôt. Une carte de la réserve, ou la réserve elle-même, vise la réserve. */
export function containerOfTarget(draft: Draft, target: DndTarget): Container | null {
  switch (target.kind) {
    case 'pool':
      return { kind: 'pool' };
    case 'tier':
      return draft.tiers.some((t) => t.id === target.tierId) ? { kind: 'tier', tierId: target.tierId } : null;
    case 'card':
      return containerOf(draft, target.key);
  }
}

export const sameContainer = (a: Container, b: Container): boolean =>
  a.kind === b.kind && (a.kind === 'pool' || a.tierId === (b as { tierId: TierId }).tierId);

/**
 * Aperçu pendant le survol (`onDragOver`) : la carte passe dans un **autre** conteneur, à la place de
 * la carte survolée (ou juste après si `after`), en dernier sur un rang, ou en réserve.
 * Dans le même conteneur, rien ne change : dnd-kit décale les cartes lui-même, le dépôt tranche.
 */
export function previewOver(draft: Draft, key: CardKey, target: DndTarget, after: boolean): Draft {
  const to = containerOfTarget(draft, target);
  if (!to || sameContainer(containerOf(draft, key), to)) return draft;
  if (to.kind === 'pool') return unrank(draft, key);
  if (target.kind === 'card' && target.key !== key) {
    const at = locate(draft, target.key);
    if (at) return place(draft, key, to.tierId, at.index + (after ? 1 : 0));
  }
  return place(draft, key, to.tierId);
}

/** Point visé à l'écran (pointeur, ou centre de la carte flottante au clavier). */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Conteneurs quittés par la carte tenue depuis le dernier mouvement du point visé. */
export interface Trail {
  readonly point: Point;
  readonly left: readonly Container[];
}

const isStill = (trail: Trail, point: Point): boolean => Math.abs(trail.point.x - point.x) < 1 && Math.abs(trail.point.y - point.y) < 1;

/** La carte vient de quitter `from` : si le point visé a bougé depuis, la trace repart de zéro. */
export function leave(trail: Trail | null, point: Point, from: Container): Trail {
  return trail && isStill(trail, point) ? { point: trail.point, left: [...trail.left, from] } : { point, left: [from] };
}

/**
 * Vrai si `to` a déjà été quitté sans que le point visé ait bougé. Changer de rang modifie la hauteur des rangs : la
 * page se décale sous un pointeur immobile, qui vise alors le rang quitté, et ainsi de suite jusqu'à l'erreur React
 * 185 (« Maximum update depth exceeded », retour du 01/12). Sans retour possible, la carte change de conteneur un
 * nombre fini de fois par mouvement. Le défilement automatique, lui, avance toujours vers de nouveaux rangs.
 */
export const isBounce = (trail: Trail | null, point: Point, to: Container): boolean =>
  trail !== null && isStill(trail, point) && trail.left.some((c) => sameContainer(c, to));

/**
 * Dépôt (`onDragEnd`) sur l'aperçu : dans le même rang, la carte prend l'index **final** de la carte
 * survolée (sémantique d'`arrayMove`, celle de `place`). Ailleurs, l'aperçu a déjà placé la carte.
 */
export function commitDrop(draft: Draft, key: CardKey, target: DndTarget | null): Draft {
  if (!target) return draft;
  const to = containerOfTarget(draft, target);
  if (!to) return draft;
  if (to.kind === 'pool') return unrank(draft, key);
  if (!sameContainer(containerOf(draft, key), to)) return previewOver(draft, key, target, false);
  if (target.kind !== 'card' || target.key === key) return draft;
  const at = locate(draft, target.key);
  return at ? place(draft, key, to.tierId, at.index) : draft;
}

export interface Position {
  readonly tierId: TierId;
  readonly label: string;
  /** 1 à `size`. */
  readonly rank: number;
  readonly size: number;
}

export function positionOf(draft: Draft, key: CardKey): Position | null {
  const at = locate(draft, key);
  if (!at) return null;
  const tier = draft.tiers.find((t) => t.id === at.tierId);
  return tier ? { tierId: tier.id, label: tier.label, rank: at.index + 1, size: tier.items.length } : null;
}

/** « S, 2 of 5 » ou « Unranked » (MoveDialog, annonces, toast de T10). */
export function describePosition(draft: Draft, key: CardKey): string {
  const p = positionOf(draft, key);
  return p ? `${p.label}, ${p.rank} of ${p.size}` : 'Unranked';
}

/** Même chose pour une phrase : « tier S, position 2 of 5 » ou « Unranked ». */
export function describePlace(draft: Draft, key: CardKey): string {
  const p = positionOf(draft, key);
  return p ? `tier ${p.label}, position ${p.rank} of ${p.size}` : 'Unranked';
}
