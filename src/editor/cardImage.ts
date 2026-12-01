// T19 — Illustration d'une carte, quel que soit son type. TS pur (éditeur et export en image).
import { collectibleImageUrl, imageUrl } from '../catalog/images.ts';
import type { CardView } from '../domain/index.ts';

export interface CardImage {
  /** `null` : la source ne donne pas d'illustration, la carte affiche son nom. */
  readonly src: string | null;
  readonly width: number;
  readonly height: number;
  /** Emote ou icône : montrée entière dans un carré, jamais recadrée. */
  readonly square: boolean;
}

export function cardImage(view: CardView): CardImage {
  if (view.kind === 'skin') return { src: imageUrl(view.champion, view.skin, 'loading'), width: 308, height: 560, square: false };
  const { image } = view.item;
  return { src: image === null ? null : collectibleImageUrl(view.patch, image), width: 256, height: 256, square: true };
}
