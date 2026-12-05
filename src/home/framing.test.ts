import { describe, expect, it } from 'vitest';
import { frameImage, isPhoneCard, MAX_ZOOM, targetFor } from './framing.ts';
import { MODES } from './modes.ts';

const SPLASH = { width: 1215, height: 717 };
/** Tailles mesurées en production (04/12) : 1440, 1000 et 360 px de large. */
const BOXES = [
  { width: 480, height: 544 },
  { width: 384, height: 264 },
  { width: 1280, height: 150 },
  { width: 920, height: 320 },
  { width: 452, height: 240 },
  { width: 920, height: 150 },
  { width: 332, height: 128 },
  { width: 300, height: 128 },
];

describe('frameImage (T21)', () => {
  for (const mode of MODES.filter((m) => m.subject)) {
    for (const box of BOXES) {
      it(`${mode.id}: the face stays in a ${box.width} × ${box.height} card, with no empty edge`, () => {
        const subject = mode.subject ?? { x: 0.5, y: 0.5 };
        const own = isPhoneCard(box) ? undefined : mode.large;
        const maxZoom = own?.maxZoom ?? MAX_ZOOM;
        const f = frameImage(box, SPLASH, subject, own?.target ?? targetFor(box), maxZoom);
        expect(f.left).toBeLessThanOrEqual(0);
        expect(f.top).toBeLessThanOrEqual(0);
        expect(f.left + f.width).toBeGreaterThanOrEqual(box.width - 1e-6);
        expect(f.top + f.height).toBeGreaterThanOrEqual(box.height - 1e-6);
        const cover = Math.max(box.width / SPLASH.width, box.height / SPLASH.height);
        expect(f.width / SPLASH.width).toBeLessThanOrEqual(cover * maxZoom + 1e-9);
        // Le visage (avec une marge de 6 % de la carte) est dans la carte.
        const fx = f.left + subject.x * f.width;
        const fy = f.top + subject.y * f.height;
        expect(fx).toBeGreaterThan(box.width * 0.06);
        expect(fx).toBeLessThan(box.width * 0.94);
        expect(fy).toBeGreaterThan(box.height * 0.06);
        expect(fy).toBeLessThan(box.height * 0.94);
        // Téléphone : le texte est à gauche (≈ 60 % de la largeur), le visage passe à droite. Le bandeau sans zoom
        // garde le visage là où l'illustration le met (≈ 55 %), à droite du texte, qui y est plus étroit.
        if (isPhoneCard(box)) expect(fx).toBeGreaterThan(box.width * 0.58);
        else if (box.height <= 160) expect(fx).toBeGreaterThan(box.width * 0.45);
      });
    }
  }

  it('reaches the target exactly when the zoom allows it, and covers without zoom when it is already there', () => {
    const box = { width: 400, height: 200 };
    const f = frameImage(box, { width: 400, height: 400 }, { x: 0.5, y: 0.5 }, { x: 0.5, y: 0.5 });
    expect(f).toEqual({ width: 400, height: 400, left: 0, top: -100 });
    // Zoom 1,5 nécessaire (≤ 1,8) : le visage arrive exactement au point visé.
    const g = frameImage(box, { width: 400, height: 400 }, { x: 0.4, y: 0.5 }, { x: 0.6, y: 0.5 });
    expect(g.width).toBeCloseTo(600);
    expect(g.left + 0.4 * g.width).toBeCloseTo(240);
    // Zoom 3 nécessaire : plafonné à 1,8, le visage s'en approche sans bord vide.
    const h = frameImage(box, { width: 400, height: 400 }, { x: 0.25, y: 0.5 }, { x: 0.75, y: 0.5 });
    expect(h.width).toBeCloseTo(720);
    expect(h.left).toBe(0);
  });

  it('the big card and the banner are not zoomed outside the phone (feedback of 05/12)', () => {
    for (const id of ['best', 'rarity']) expect(MODES.find((m) => m.id === id)?.large?.maxZoom, id).toBe(1);
    expect(isPhoneCard({ width: 332, height: 128 })).toBe(true);
    expect(isPhoneCard({ width: 920, height: 150 })).toBe(false);
    expect(isPhoneCard({ width: 480, height: 544 })).toBe(false);
  });

  it('picks the target from the card shape', () => {
    expect(targetFor({ width: 332, height: 128 }).x).toBeGreaterThan(0.7);
    expect(targetFor({ width: 920, height: 320 }).x).toBeGreaterThan(0.6);
    expect(targetFor({ width: 480, height: 544 })).toEqual({ x: 0.55, y: 0.28 });
  });
});
