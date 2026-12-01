// Rendu de l'image exportée sur un <canvas> (navigateur) : polices et couleurs du site (thème courant), portraits
// Data Dragon chargés en CORS (Data Dragon répond `Access-Control-Allow-Origin: *`) : le canvas reste exportable.
// Chargé à la demande (import dynamique depuis ExportDialog), hors du paquet de l'éditeur (T12).
import { CARD_H, CARD_W, FONTS, LABEL_W, layout, type Measure, PAD, renderScale, wrap } from './layout.ts';
import type { ExportModel } from './model.ts';

export interface RenderResult {
  readonly canvas: HTMLCanvasElement;
  /** Illustrations qui n'ont pas pu être chargées (remplacées par les initiales). */
  readonly failed: number;
  readonly width: number;
  readonly height: number;
}

const LABEL_INK = '#0A1428';

function tokens(): Record<'bg' | 'surface' | 'well' | 'line' | 'text' | 'muted' | 'cyan', string> {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string): string => css.getPropertyValue(name).trim() || fallback;
  return {
    bg: v('--bg', '#0A1428'),
    surface: v('--surface', '#0F1C30'),
    well: v('--well', '#0C182A'),
    line: v('--line', '#1D2E46'),
    text: v('--text', '#F0E6D2'),
    muted: v('--muted', '#A6B3C4'),
    cyan: v('--cyan', '#0AC8B9'),
  };
}

async function loadImages(urls: readonly string[], onProgress: (done: number, total: number) => void, signal?: AbortSignal): Promise<Map<string, ImageBitmap | null>> {
  const out = new Map<string, ImageBitmap | null>();
  const queue = [...new Set(urls)];
  let done = 0;
  const worker = async (): Promise<void> => {
    for (let url = queue.shift(); url !== undefined; url = queue.shift()) {
      signal?.throwIfAborted();
      try {
        const res = await fetch(url, { mode: 'cors', signal: signal ?? null });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        out.set(url, await createImageBitmap(await res.blob()));
      } catch (err) {
        if (signal?.aborted) throw err;
        out.set(url, null);
      }
      onProgress(++done, out.size + queue.length);
    }
  };
  onProgress(0, queue.length);
  await Promise.all(Array.from({ length: Math.min(8, queue.length) }, worker));
  return out;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Dessine l'image (portrait recadré en haut comme dans l'éditeur : `object-position: 50% 12%`). */
function drawCover(ctx: CanvasRenderingContext2D, img: ImageBitmap, x: number, y: number, w: number, h: number): void {
  const scale = Math.max(w / img.width, h / img.height);
  const sw = w / scale;
  const sh = h / scale;
  const sx = (img.width - sw) / 2;
  const sy = (img.height - sh) * 0.12;
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
}

/** Dessine l'image entière, centrée sur un fond calme (emotes et icônes, T19). */
function drawContain(ctx: CanvasRenderingContext2D, img: ImageBitmap, x: number, y: number, w: number, h: number): void {
  const scale = Math.min(w / img.width, h / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

export async function renderExport(
  model: ExportModel,
  opts: { onProgress?: (done: number, total: number) => void; signal?: AbortSignal } = {},
): Promise<RenderResult> {
  await Promise.all(Object.values(FONTS).map((f) => document.fonts.load(f).catch(() => [])));
  const urls = model.tiers.flatMap((t) => t.cards.map((c) => c.image)).filter((u): u is string => u !== null);
  const images = await loadImages(urls, opts.onProgress ?? (() => undefined), opts.signal);

  const probe = document.createElement('canvas').getContext('2d');
  if (!probe) throw new Error('Canvas is not available in this browser.');
  const measure: Measure = (text, font) => {
    probe.font = font;
    return probe.measureText(text).width;
  };
  const L = layout(model, measure);
  const scale = renderScale(L.width, L.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(L.width * scale);
  canvas.height = Math.round(L.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available in this browser.');
  ctx.scale(scale, scale);
  const c = tokens();

  ctx.fillStyle = c.bg;
  ctx.fillRect(0, 0, L.width, L.height);
  ctx.textBaseline = 'top';

  // En-tête : mode en capitales, puis le périmètre.
  ctx.fillStyle = c.text;
  ctx.font = FONTS.heading;
  L.headingLines.forEach((line, i) => {
    ctx.fillText(line, PAD, L.headingY + i * 56);
  });
  ctx.fillStyle = c.muted;
  ctx.font = FONTS.subheading;
  L.subLines.forEach((line, i) => {
    ctx.fillText(line, PAD, L.subY + i * 28);
  });

  // Rangs : fond calme, étiquette colorée pleine hauteur, cartes.
  let failed = 0;
  model.tiers.forEach((tier, ti) => {
    const row = L.rows[ti];
    if (!row) return;
    ctx.fillStyle = c.well;
    roundRect(ctx, PAD, row.y, L.width - 2 * PAD, row.h, 12);
    ctx.fill();
    ctx.strokeStyle = c.line;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.save();
    roundRect(ctx, PAD, row.y, LABEL_W, row.h, 12);
    ctx.clip();
    ctx.fillStyle = tier.color;
    ctx.fillRect(PAD, row.y, LABEL_W, row.h);
    ctx.restore();
    ctx.fillStyle = LABEL_INK;
    ctx.font = FONTS.label;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const labelLines = wrap(tier.label, FONTS.label, LABEL_W - 12, measure, 2);
    labelLines.forEach((l, i) => {
      ctx.fillText(l, PAD + LABEL_W / 2, row.y + row.h / 2 + (i - (labelLines.length - 1) / 2) * 40);
    });
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    tier.cards.forEach((card, ci) => {
      const at = row.cards[ci];
      if (!at) return;
      const img = card.image ? images.get(card.image) : null;
      ctx.save();
      roundRect(ctx, at.x, at.y, CARD_W, CARD_H, 8);
      ctx.clip();
      if (img && card.contain) {
        ctx.fillStyle = c.surface;
        ctx.fillRect(at.x, at.y, CARD_W, CARD_H);
        drawContain(ctx, img, at.x, at.y, CARD_W, CARD_H);
      } else if (img) drawCover(ctx, img, at.x, at.y, CARD_W, CARD_H);
      else {
        if (card.image) failed++;
        ctx.fillStyle = c.surface;
        ctx.fillRect(at.x, at.y, CARD_W, CARD_H);
        ctx.fillStyle = c.muted;
        ctx.font = FONTS.initials;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(card.initials, at.x + CARD_W / 2, at.y + CARD_H / 2);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
      }
      // Année d'une réédition, en bas à droite de l'illustration, comme sur la carte.
      if (card.year) {
        ctx.font = FONTS.year;
        const w = measure(card.year, FONTS.year) + 10;
        ctx.fillStyle = 'rgba(10, 20, 40, 0.78)';
        roundRect(ctx, at.x + CARD_W - w - 4, at.y + CARD_H - 19, w, 15, 4);
        ctx.fill();
        ctx.fillStyle = '#F5EFE3';
        ctx.textBaseline = 'middle';
        ctx.fillText(card.year, at.x + CARD_W - w + 1, at.y + CARD_H - 11.5);
        ctx.textBaseline = 'top';
      }
      ctx.restore();
      roundRect(ctx, at.x + 0.5, at.y + 0.5, CARD_W - 1, CARD_H - 1, 8);
      ctx.strokeStyle = c.line;
      ctx.stroke();
      ctx.fillStyle = c.text;
      ctx.font = FONTS.cardTitle;
      const titleLines = wrap(card.title, FONTS.cardTitle, CARD_W, measure, 2);
      titleLines.forEach((l, i) => {
        ctx.fillText(l, at.x, at.y + CARD_H + 8 + i * 15);
      });
      if (card.subtitle) {
        // Juste sous le nom (une ou deux lignes), comme sur la carte de l'éditeur.
        ctx.fillStyle = c.muted;
        ctx.font = FONTS.cardSub;
        ctx.fillText(wrap(card.subtitle, FONTS.cardSub, CARD_W, measure, 1)[0] ?? '', at.x, at.y + CARD_H + 8 + titleLines.length * 15 + 1);
      }
    });
  });

  // Pied : l'adresse du site, en petit.
  ctx.fillStyle = c.cyan;
  ctx.font = FONTS.site;
  ctx.fillText(model.site, PAD, L.siteY);

  for (const img of images.values()) img?.close();
  return { canvas, failed, width: L.width, height: L.height };
}

export const canvasBlob = (canvas: HTMLCanvasElement, type: 'image/png' | 'image/jpeg', quality?: number): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error('The image could not be encoded.'));
    }, type, quality);
  });
