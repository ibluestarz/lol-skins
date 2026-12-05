// T21 — Cadrage des illustrations de l'accueil. TS pur (testé) : la même image sert dans une carte haute (grande
// carte Best), une carte paysage, un bandeau 1280 × 150 et une carte de téléphone 332 × 128. Un seul point de cadrage
// en pourcentage ne garde pas la tête dans le cadre partout (retour du 04/12 : Risen Legend Ahri sans tête). On place
// donc le visage, mesuré dans l'image, à un point visé de la carte, hors du texte, avec le zoom juste nécessaire.

export interface Size {
  readonly width: number;
  readonly height: number;
}

/** Point en fractions (0 à 1) : d'une image (le visage) ou d'une carte (où le mettre). */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Image posée dans la carte : taille et décalage en pixels CSS (décalages ≤ 0, jamais de bord vide). */
export interface Frame {
  readonly width: number;
  readonly height: number;
  readonly left: number;
  readonly top: number;
}

/** Zoom maximal au-delà de la couverture : le splash Data Dragon fait 1215 px de large, plus serait flou. */
export const MAX_ZOOM = 1.8;

const clamp = (v: number, min: number, max: number): number => Math.min(max, Math.max(min, v));

/** Carte de téléphone (< 700 px : toutes les cartes font environ 332 × 128). */
export const isPhoneCard = (box: Size): boolean => box.height <= 160 && box.width < 600;

/**
 * Où mettre le visage : les cartes basses (téléphone, bandeau) ont le texte à gauche, le visage va à droite ; les
 * autres ont le texte en bas, le visage va dans le tiers haut. La grande carte paysage (1100 px) est entre les deux.
 */
export function targetFor(box: Size): Point {
  if (box.height <= 160) return { x: 0.8, y: 0.42 };
  if (box.width / box.height >= 2.2) return { x: 0.68, y: 0.32 };
  return { x: 0.55, y: 0.28 };
}

/**
 * Taille et position de l'image : couvre la carte, puis zoome (au plus `maxZoom`) pour que le visage puisse atteindre
 * le point visé ; s'il ne le peut pas, il s'en approche autant que possible, toujours sans laisser de bord vide.
 */
export function frameImage(box: Size, image: Size, subject: Point, target: Point = targetFor(box), maxZoom = MAX_ZOOM): Frame {
  const cover = Math.max(box.width / image.width, box.height / image.height);
  // Pour que le visage (fraction f) se pose à t × carte, l'image doit dépasser des deux côtés : W ≥ t·B / f et
  // W ≥ (1 − t)·B / (1 − f).
  const need = (b: number, t: number, f: number, i: number): number => Math.max(f > 0 ? (t * b) / f : 0, f < 1 ? ((1 - t) * b) / (1 - f) : 0) / i;
  const wanted = Math.max(cover, need(box.width, target.x, subject.x, image.width), need(box.height, target.y, subject.y, image.height));
  const scale = Math.min(wanted, cover * maxZoom);
  const width = image.width * scale;
  const height = image.height * scale;
  return {
    width,
    height,
    left: clamp(target.x * box.width - subject.x * width, box.width - width, 0),
    top: clamp(target.y * box.height - subject.y * height, box.height - height, 0),
  };
}
