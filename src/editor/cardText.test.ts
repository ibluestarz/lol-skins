import { describe, expect, it } from 'vitest';
import { catalog } from '../domain/__fixtures__/catalog.ts';
import { newDraft, resolveCard } from '../domain/index.ts';
import { cardLabel, cardText, cardTitle, splitYear } from './cardText.ts';

const KAISA_2022 = 145039;

describe('reissue year (29/11)', () => {
  it('splits a trailing year from the name; other names are left untouched', () => {
    expect(splitYear("Prestige K/DA Kai'Sa (2022)")).toEqual({ name: "Prestige K/DA Kai'Sa", year: '2022' });
    expect(splitYear('Hextech Swain')).toEqual({ name: 'Hextech Swain', year: null });
    expect(splitYear('Odyssey (Gold)')).toEqual({ name: 'Odyssey (Gold)', year: null });
  });

  it('a reissue shows its name without the year (the year goes on the art); the accessible name and the tooltip keep it', () => {
    const view = resolveCard(catalog, newDraft(catalog, 'full', []), KAISA_2022);
    if (!view.available) throw new Error('unavailable');
    const t = cardText('full', view);
    expect(t).toMatchObject({ title: "Prestige K/DA Kai'Sa", year: '2022', name: "Prestige K/DA Kai'Sa (2022)" });
    // Texte visible (nom, rareté) d'abord et dans l'ordre (WCAG 2.5.3), puis l'année.
    expect(cardLabel('full', view, 'Unranked')).toBe("Prestige K/DA Kai'Sa, Mythic, 2022 edition, Unranked");
    expect(cardTitle('full', view)).toBe("Prestige K/DA Kai'Sa (2022) — Mythic");
  });

  it('Best: the chosen reissue is the subtitle without the year; the tooltip keeps it', () => {
    const d = newDraft(catalog, 'best', []);
    const kaisa = catalog.skins.find((s) => s.id === KAISA_2022)?.championId as number;
    const view = resolveCard(catalog, { ...d, choice: { [kaisa]: KAISA_2022 } }, kaisa);
    if (!view.available) throw new Error('unavailable');
    expect(cardText('best', view)).toMatchObject({ title: "Kai'Sa", subtitle: "Prestige K/DA Kai'Sa", year: '2022' });
    expect(cardTitle('best', view)).toBe("Kai'Sa — Prestige K/DA Kai'Sa (2022)");
  });
});
