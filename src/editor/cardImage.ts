// T19 — Illustration d'une carte, quel que soit son type. TS pur (éditeur et export en image).
import { collectibleImageOf, imageUrl } from '../catalog/images.ts';
import type { CardView } from '../domain/index.ts';

export interface CardImage {
  /** `null` : la source ne donne pas d'illustration, la carte affiche son nom. */
  readonly src: string | null;
  readonly width: number;
  readonly height: number;
  /** Emote, icône ou objet : montré entier dans un carré, jamais recadré. */
  readonly square: boolean;
}

export function cardImage(view: CardView): CardImage {
  if (view.kind === 'skin') return { src: imageUrl(view.champion, view.skin, 'loading'), width: 308, height: 560, square: false };
  const { image, type } = view.item;
  // Objet du jeu : icône Data Dragon de 64 px (T22).
  const size = type === 'item' ? 64 : 256;
  return { src: image === null ? null : collectibleImageOf(type, view.patch, image), width: size, height: size, square: true };
}
