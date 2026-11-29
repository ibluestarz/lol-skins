import { describe, expect, it } from 'vitest';
import { championGender, GENDER_TABLE, matchesGender } from '../catalog/genders.ts';
import { catalog } from './__fixtures__/catalog.ts';
import { canonicalize, newDraft, pool } from './index.ts';

const aliases = new Set(catalog.champions.map((c) => c.alias));
const names = (view: ReturnType<typeof pool>) => new Set(view.groups.flatMap((g) => g.items.map((c) => c.champion.alias)));

describe('champion gender filter (29/11)', () => {
  it('the table names real champions, each once', () => {
    const all = [...GENDER_TABLE.female, ...GENDER_TABLE.male];
    expect(new Set(all).size).toBe(all.length);
    for (const a of all) expect(aliases.has(a), a).toBe(true);
    expect(championGender('Ahri')).toBe('female');
    expect(championGender('Swain')).toBe('male');
    // Sans genre ou incertain : absent de la table.
    for (const a of ['Fiddlesticks', 'Nocturne', 'KogMaw', 'Kindred']) expect(championGender(a), a).toBeNull();
  });

  it('a champion with no known gender passes both filters; no filter keeps everyone', () => {
    expect(matchesGender('Fiddlesticks', 'female')).toBe(true);
    expect(matchesGender('Fiddlesticks', 'male')).toBe(true);
    expect(matchesGender('Ahri', 'male')).toBe(false);
    expect(matchesGender('Ahri', null)).toBe(true);
    expect(matchesGender('SomeNewChampion', 'female')).toBe(true);
  });

  it('Best: Female keeps female and genderless champions, Male the male ones and the genderless; together they cover everyone', () => {
    const d = newDraft(catalog, 'best', []);
    const all = names(pool(d, catalog));
    const female = names(pool(d, catalog, { gender: 'female' }));
    const male = names(pool(d, catalog, { gender: 'male' }));
    expect(female.has('Ahri') && !female.has('Swain') && female.has('Fiddlesticks')).toBe(true);
    expect(male.has('Swain') && !male.has('Ahri') && male.has('Fiddlesticks')).toBe(true);
    expect(new Set([...female, ...male])).toEqual(all);
    expect(female.size + male.size).toBeGreaterThan(all.size);
  });

  it('skin modes filter on the champion of each skin, and the count follows', () => {
    const sel = canonicalize(catalog, 'lines', ['star-guardian']);
    const d = newDraft(catalog, sel.mode, sel.scope);
    const v = pool(d, catalog, { gender: 'male' });
    expect(v.matched).toBeLessThan(v.unranked);
    for (const g of v.groups) for (const c of g.items) expect(matchesGender(c.champion.alias, 'male')).toBe(true);
  });
});
