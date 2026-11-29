// Mise en page de l'image exportée (pure : la mesure du texte est injectée, testable sans canvas).
// Unités logiques (CSS px) ; le rendu multiplie par l'échelle choisie selon la taille maximale d'un canvas.
import type { ExportModel } from './model.ts';

export const PAD = 48;
export const LABEL_W = 88;
export const CARD_W = 96;
export const CARD_H = 120;
export const GAP = 12;
export const ROW_PAD = 14;
/** Image, puis nom (deux lignes de 15 px) et sous-titre (une ligne de 15 px). */
export const SLOT_H = CARD_H + 8 + 30 + 15;
export const EMPTY_ROW_H = 72;

export const FONTS = {
  heading: '700 52px "Barlow Semi Condensed", Inter, sans-serif',
  subheading: '600 20px Inter, sans-serif',
  label: '700 40px "Barlow Semi Condensed", Inter, sans-serif',
  cardTitle: '600 12px Inter, sans-serif',
  cardSub: '400 11px Inter, sans-serif',
  initials: '700 28px "Barlow Semi Condensed", Inter, sans-serif',
  site: '600 14px Inter, sans-serif',
  year: '700 11px "Barlow Semi Condensed", Inter, sans-serif',
} as const;

export type Measure = (text: string, font: string) => number;

/** Découpe `text` en lignes de largeur ≤ `max` ; au-delà de `maxLines`, la dernière se termine par « … ». */
export function wrap(text: string, font: string, max: number, measure: Measure, maxLines = Infinity): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (measure(next, font) <= max || !line) line = next;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines.map((l) => ellipsize(l, font, max, measure));
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = ellipsize(`${kept[maxLines - 1] ?? ''}…`, font, max, measure, true);
  return kept;
}

/** Raccourcit une ligne trop large avec « … » (mot très long, nom de skin sur une carte). */
export function ellipsize(line: string, font: string, max: number, measure: Measure, force = false): string {
  if (!force && measure(line, font) <= max) return line;
  let s = line.replace(/…$/, '');
  while (s.length > 1 && measure(`${s}…`, font) > max) s = s.slice(0, -1).trimEnd();
  return `${s}…`;
}

export interface RowLayout {
  readonly y: number;
  readonly h: number;
  readonly cards: readonly { readonly x: number; readonly y: number }[];
}

export interface Layout {
  readonly width: number;
  readonly height: number;
  readonly headingY: number;
  /** Titre sur une ou deux lignes (titre libre du joueur). */
  readonly headingLines: readonly string[];
  readonly subLines: readonly string[];
  readonly subY: number;
  readonly rows: readonly RowLayout[];
  readonly siteY: number;
}

export const CARDS_X = PAD + LABEL_W + ROW_PAD;
/** Cartes par ligne : le rang le plus rempli, entre 6 (titre et mention lisibles) et 10 (image partageable). */
export const MIN_PER_ROW = 6;
export const MAX_PER_ROW = 10;

export const perRowFor = (model: ExportModel): number =>
  Math.max(MIN_PER_ROW, Math.min(MAX_PER_ROW, Math.max(0, ...model.tiers.map((t) => t.cards.length))));

/** Largeur de l'image : juste ce qu'il faut pour `perRow` cartes. */
export const widthFor = (perRow: number): number => CARDS_X + perRow * (CARD_W + GAP) - GAP + ROW_PAD + PAD;

export function layout(model: ExportModel, measure: Measure): Layout {
  const perRow = perRowFor(model);
  const W = widthFor(perRow);
  const textW = W - 2 * PAD;
  let y = PAD;
  const headingY = y;
  const headingLines = wrap(model.heading, FONTS.heading, textW, measure, 2);
  y += headingLines.length * 56;
  const subLines = model.subheading ? wrap(model.subheading, FONTS.subheading, textW, measure, 4) : [];
  const subY = y + 6;
  y = subY + subLines.length * 28 + 28;
  const rows: RowLayout[] = model.tiers.map((t) => {
    const n = t.cards.length;
    const lines = Math.ceil(n / perRow);
    const h = n ? lines * SLOT_H + (lines - 1) * GAP + 2 * ROW_PAD : EMPTY_ROW_H;
    const cards = t.cards.map((_, i) => ({
      x: CARDS_X + (i % perRow) * (CARD_W + GAP),
      y: y + ROW_PAD + Math.floor(i / perRow) * (SLOT_H + GAP),
    }));
    const row = { y, h, cards };
    y += h + GAP;
    return row;
  });
  y += 24 - GAP;
  const siteY = y;
  y += 18 + PAD;
  return { width: W, height: y, headingY, headingLines, subLines, subY, rows, siteY };
}

/** Échelle de rendu : 2 (écrans haute densité), réduite pour tenir dans la surface maximale d'un canvas iOS. */
export function renderScale(width: number, height: number, maxPixels = 16_000_000, maxSide = 32_000): number {
  // Arrondi vers le bas au millième : la surface obtenue ne dépasse jamais la limite.
  const s = Math.min(2, Math.sqrt(maxPixels / (width * height)), maxSide / height, maxSide / width);
  return Math.max(0.25, Math.floor(s * 1000) / 1000);
}
