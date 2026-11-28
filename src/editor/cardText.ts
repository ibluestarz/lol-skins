// T08 — Textes d'une carte : nom visible (deux lignes), sous-titre et rareté.
// TS pur (vérifié aussi par tsconfig.node.json).

import { RARITIES } from '../catalog/schema.ts';
import type { CardView, ModeId, RarityId, UnavailableCard } from '../domain/index.ts';

const RARITY_LABEL = new Map<RarityId, string>(RARITIES.map((r) => [r.id, r.label]));

export interface CardText {
  /** Nom principal, sur deux lignes au plus. */
  readonly title: string;
  /** Ligne secondaire : « Base skin », en `best` le skin choisi, sinon la rareté du skin (T09 étape 6). */
  readonly subtitle: string | null;
  /** Rareté affichée (`null` pour une base ou une rareté inconnue). */
  readonly rarity: RarityId | null;
  readonly rarityLabel: string | null;
  /** Nom complet lu par les lecteurs d'écran : « Goth Annie », « Annie, Base skin ». */
  readonly name: string;
  /** Nom court des messages (toasts, annonces) : « Goth Annie », « Annie » en best, « Annie (base skin) » ailleurs. */
  readonly short: string;
}

/**
 * Mode `best` : la carte est le champion, le sous-titre est le skin affiché.
 * Modes par skin : la carte est le skin ; une base porte le nom du champion et « Base skin ».
 */
export function cardText(mode: ModeId, card: CardView): CardText {
  const rarity = card.skin.isBase ? null : card.skin.rarityId;
  const rarityLabel = rarity ? (RARITY_LABEL.get(rarity) ?? null) : null;
  if (mode === 'best' || card.skin.isBase) {
    const subtitle = card.skin.isBase ? 'Base skin' : card.skin.name;
    const short = mode === 'best' ? card.champion.name : `${card.champion.name} (base skin)`;
    return { title: card.champion.name, subtitle, rarity, rarityLabel, name: `${card.champion.name}, ${subtitle}`, short };
  }
  // Rare et Standard n'ont pas de gemme : le sous-titre textuel est leur seul repère visible.
  return { title: card.skin.name, subtitle: rarityLabel, rarity, rarityLabel, name: card.skin.name, short: card.skin.name };
}

/**
 * Badge de gamme (mode `lines` à plusieurs familles, T09 ; maquette : « Star Guardian · PROJECT ») : les familles
 * cochées du skin, dans l'ordre de `families`. `null` si le skin n'en a aucune.
 */
export function familyBadge(skinFamilyIds: readonly string[], families: readonly { readonly id: string; readonly name: string }[]): string | null {
  const hits = families.filter((f) => skinFamilyIds.includes(f.id));
  return hits.length ? hits.map((f) => f.name).join(' · ') : null;
}

/** Initiales de repli quand l'illustration manque : « Twisted Fate » → « TF ». */
export function initials(name: string): string {
  const words = name.split(/[\s'’.-]+/u).filter(Boolean);
  return (words.length > 1 ? (words[0]?.[0] ?? '') + (words[1]?.[0] ?? '') : name.slice(0, 2)).toUpperCase();
}

/**
 * Nom accessible d'une carte : « gamme, nom, rareté, rang et position » ; l'action vient des instructions
 * (aria-describedby). En `best`, la rareté suit le skin choisi.
 */
export function cardLabel(mode: ModeId, view: CardView | UnavailableCard, place: string, badge: string | null = null): string {
  if (!view.available) return `Unavailable entry, ${place}`;
  const t = cardText(mode, view);
  return [badge, t.name, t.rarityLabel, place].filter(Boolean).join(', ');
}

/** Infobulle d'une carte (maquette : « Ahri — K/DA ALL OUT Ahri »). */
export function cardTitle(mode: ModeId, view: CardView | UnavailableCard): string {
  if (!view.available) return 'Unavailable entry — No longer in the catalog';
  const t = cardText(mode, view);
  return t.subtitle ? `${t.title} — ${t.subtitle}` : t.title;
}
