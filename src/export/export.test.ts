import { describe, expect, it } from 'vitest';
import { canonicalize, newDraft, place } from '../domain/index.ts';
import { catalog } from '../domain/__fixtures__/catalog.ts';
import { CARD_W, ellipsize, layout, MAX_PER_ROW, MIN_PER_ROW, PAD, perRowFor, renderScale, widthFor, wrap } from './layout.ts';
import { exportModel } from './model.ts';
import { jpegToPdf } from './pdf.ts';

/** Mesure factice : 7 px par caractère. */
const measure = (text: string): number => text.length * 7;
const champion = (alias: string) => catalog.champions.find((c) => c.alias === alias)?.id as number;

describe('exportModel (T16)', () => {
  it('Selected Champions: heading in capitals, champions as subtitle, tiers and cards as in the editor', () => {
    const sel = canonicalize(catalog, 'multi', [champion('Swain'), champion('Fizz')]);
    let d = newDraft(catalog, sel.mode, sel.scope);
    const s = d.tiers[0]?.id as string;
    d = place(d, 105000, s);
    d = place(d, 50011, s);
    const m = exportModel(catalog, d, 'https://lol-skins.bluestarz.workers.dev/');
    expect(m.heading).toBe('SELECTED CHAMPIONS');
    expect(m.subheading).toBe('Fizz · Swain');
    expect(m.ranked).toBe(2);
    expect(m.tiers.map((t) => t.label)).toEqual(['S', 'A', 'B', 'C', 'D']);
    expect(m.tiers[0]?.cards.map((c) => [c.title, c.subtitle])).toEqual([['Fizz', 'Base skin'], ['Hextech Swain', 'Mythic']]);
    expect(m.tiers[0]?.cards[0]?.image).toBe('https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Fizz_0.jpg');
    expect(m.site).toBe('lol-skins.bluestarz.workers.dev');
    // Pas de mention Riot sur l'image (décision du 29/11, docs/policy.md Q5).
    expect(m).not.toHaveProperty('notice');
    expect(m.fileStem).toBe('league-of-skins-fizz-swain');
  });

  it('Skin Lines and Skin Rarity list their scope in the editor order; Full and Best have no subtitle', () => {
    const lines = canonicalize(catalog, 'lines', ['star-guardian', 'project']);
    expect(exportModel(catalog, newDraft(catalog, lines.mode, lines.scope), 'x').subheading).toBe('PROJECT · Star Guardian');
    const rarity = canonicalize(catalog, 'rarity', ['ultimate', 'mythic']);
    expect(exportModel(catalog, newDraft(catalog, rarity.mode, rarity.scope), 'x')).toMatchObject({ heading: 'SKIN RARITY', subheading: 'Ultimate · Mythic' });
    const best = exportModel(catalog, newDraft(catalog, 'best', []), 'x');
    expect(best).toMatchObject({ heading: 'BEST SKIN PER CHAMPION', subheading: null, ranked: 0 });
    expect(best.fileStem).toBe('league-of-skins-my-best-skin-per-champion');
  });

  it('a title edited by the player becomes the heading; the mode moves into the subtitle (request of 29/11)', () => {
    const sel = canonicalize(catalog, 'lines', ['star-guardian', 'project']);
    const d = newDraft(catalog, sel.mode, sel.scope);
    expect(exportModel(catalog, d, 'x')).toMatchObject({ heading: 'SKIN LINES', subheading: 'PROJECT · Star Guardian', customTitle: false });
    const renamed = { ...d, title: '  My waifu tier list ' };
    expect(exportModel(catalog, renamed, 'x')).toMatchObject({
      heading: 'My waifu tier list',
      subheading: 'Skin Lines · PROJECT · Star Guardian',
      customTitle: true,
      fileStem: 'league-of-skins-my-waifu-tier-list',
    });
    const best = { ...newDraft(catalog, 'best', []), title: 'Husbandos' };
    expect(exportModel(catalog, best, 'x')).toMatchObject({ heading: 'Husbandos', subheading: 'Best Skin per Champion' });
    // Titre vidé : le titre de base revient.
    expect(exportModel(catalog, { ...d, title: '   ' }, 'x')).toMatchObject({ heading: 'SKIN LINES', customTitle: false });
    // Un long titre tient sur deux lignes au plus.
    const L = layout(exportModel(catalog, { ...d, title: 'A very long tier list title '.repeat(8) }, 'x'), measure);
    expect(L.headingLines).toHaveLength(2);
  });

  it('an entry missing from the catalog is drawn as unavailable, without artwork', () => {
    const sel = canonicalize(catalog, 'full', []);
    let d = newDraft(catalog, sel.mode, sel.scope);
    d = { ...d, tiers: d.tiers.map((t, i) => (i === 0 ? { ...t, items: [999_999_999] } : t)) };
    expect(exportModel(catalog, d, 'x').tiers[0]?.cards[0]).toMatchObject({ title: 'Unavailable entry', image: null });
  });
});

describe('layout', () => {
  it('wraps and ellipsizes text to the available width', () => {
    expect(wrap('one two three four', 'f', 7 * 9, measure)).toEqual(['one two', 'three', 'four']);
    expect(wrap('one two three four', 'f', 7 * 9, measure, 2)).toEqual(['one two', 'three…']);
    expect(ellipsize('Supercalifragilistic', 'f', 7 * 8, measure)).toBe('Superca…');
  });

  it('fits the width to the fullest tier, between 6 and 10 cards per line', () => {
    const sel = canonicalize(catalog, 'full', []);
    const d = newDraft(catalog, sel.mode, sel.scope);
    const keys = catalog.skins.slice(0, 25).map((s) => s.id);
    const one = exportModel(catalog, { ...d, tiers: d.tiers.map((t, i) => (i === 0 ? { ...t, items: keys.slice(0, 2) } : t)) }, 'x');
    const many = exportModel(catalog, { ...d, tiers: d.tiers.map((t, i) => (i === 0 ? { ...t, items: keys } : t)) }, 'x');
    expect(perRowFor(one)).toBe(MIN_PER_ROW);
    expect(perRowFor(many)).toBe(MAX_PER_ROW);
    const L = layout(many, measure);
    expect(L.width).toBe(widthFor(MAX_PER_ROW));
    const row = L.rows[0];
    expect(row?.cards).toHaveLength(25);
    // 25 cartes à 10 par ligne : 3 lignes ; la 11ᵉ revient à gauche.
    expect(row?.cards[10]?.x).toBe(row?.cards[0]?.x);
    expect((row?.cards[10]?.y ?? 0) > (row?.cards[0]?.y ?? 0)).toBe(true);
    expect(Math.max(...(row?.cards.map((c) => c.x + CARD_W) ?? []))).toBeLessThanOrEqual(L.width - PAD);
    expect(L.siteY).toBeGreaterThan(Math.max(...L.rows.map((r) => r.y + r.h)));
    expect(L.height).toBeGreaterThan(L.siteY);
  });

  it('scales down to stay within the largest canvas a phone can draw', () => {
    expect(renderScale(1000, 2000)).toBe(2);
    const s = renderScale(1300, 40_000);
    expect(1300 * 40_000 * s * s).toBeLessThanOrEqual(16_000_000);
  });
});

describe('jpegToPdf', () => {
  it('writes a one-page PDF whose cross-reference offsets point at each object', () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const pdf = jpegToPdf(jpeg, { width: 200, height: 100 }, { width: 100, height: 50 }, 'SKIN LINES (test)');
    const text = new TextDecoder('latin1').decode(pdf);
    expect(text.startsWith('%PDF-1.4\n')).toBe(true);
    expect(text.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(text).toContain('/MediaBox [0 0 100 50]');
    expect(text).toContain('/Width 200 /Height 100');
    expect(text).toContain('/Title (SKIN LINES \\(test\\))');
    const xref = Number(/startxref\n(\d+)/.exec(text)?.[1]);
    expect(text.slice(xref, xref + 4)).toBe('xref');
    const offsets = [...text.slice(xref).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
    expect(offsets).toHaveLength(6);
    offsets.forEach((o, i) => {
      expect(text.slice(o, o + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`);
    });
  });
});
