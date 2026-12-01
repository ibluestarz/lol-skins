import { describe, expect, it } from 'vitest';
import { RARITIES } from '../catalog/schema.ts';
import { catalog, FIZZ, SWAIN } from './__fixtures__/catalog.ts';
import { type Draft, indexCatalog } from './model.ts';
import { chooseSkin, newDraft, place } from './ranking.ts';
import { eligibleKeys } from './scope.ts';
import { type CardView, norm, pool, type PoolView, queryTokens, resolveCard, type SkinCardView } from './search.ts';

const index = indexCatalog(catalog);
const keys = (v: PoolView): number[] => v.groups.flatMap((g) => g.items.map((c) => c.key));
const asSkin = (c: CardView | undefined): SkinCardView => {
  if (c?.kind !== 'skin') throw new Error('expected a skin card');
  return c;
};
const multi = (): Draft => newDraft(catalog, 'multi', [SWAIN, FIZZ]);

describe('norm and queryTokens', () => {
  it.each([
    ['K/DA', 'kda'],
    ["Kai'Sa", 'kaisa'],
    ['Nunu & Willump', 'nunuwillump'],
    ['La Ilusión', 'lailusion'],
    ['ＰＲＯＪＥＣＴ', 'project'],
    ['   ', ''],
  ])('%j → %j', (input, out) => {
    expect(norm(input)).toBe(out);
  });

  it('splits on whitespace and drops empty tokens', () => {
    expect(queryTokens('  Star  Guardian ')).toEqual(['star', 'guardian']);
    expect(queryTokens(' / ')).toEqual([]);
  });
});

describe('pool', () => {
  it('Swain + Fizz, search "Fizz": only unranked Fizz cards; the ranked Swain cards and the draft do not change', () => {
    const d = place(place(multi(), 50001, 't1'), 50011, 't2');
    const snapshot = structuredClone(d);
    const view = pool(d, catalog, { search: 'Fizz' });
    expect(keys(view)).toHaveLength(14);
    expect(keys(view).every((k) => index.skins.get(k)?.championId === FIZZ)).toBe(true);
    expect(view).toMatchObject({ eligible: 25, unranked: 23, matched: 14, grouping: 'none' });
    expect(d).toEqual(snapshot);
  });

  it('searches rarity, family, skin and champion names, accent- and case-insensitive, all words required', () => {
    const full = newDraft(catalog, 'full');
    // Les 173 Mythic, plus « Mythic Cassiopeia » (69003, Standard) trouvée par son nom.
    const mythic = keys(pool(full, catalog, { search: 'MYTHIC' }));
    expect(mythic).toHaveLength(174);
    expect(mythic).toEqual(expect.arrayContaining([...eligibleKeys(catalog, 'rarity', ['mythic']), 69003]));
    // 25 depuis la révision de D3 (29/11) : les paliers de K/DA ALL OUT Seraphine comptent.
    expect(pool(full, catalog, { search: 'kda' }).matched).toBe(25);
    expect(pool(full, catalog, { search: 'ilusion' }).matched).toBeGreaterThanOrEqual(5);
    expect(pool(full, catalog, { search: 'kaisa' }).matched).toBe(index.skinsOf.get(145)?.length);
    expect(pool(full, catalog, { search: 'nunu willump' }).matched).toBe(index.skinsOf.get(20)?.length);
    expect(keys(pool(full, catalog, { search: 'swain crystal' }))).toEqual([50012]);
    expect(pool(full, catalog, { search: 'zzzz' })).toMatchObject({ matched: 0, unranked: 2145, groups: [] });
  });

  it('best mode searches the displayed skin', () => {
    const d = chooseSkin(newDraft(catalog, 'best'), catalog, SWAIN, 50012);
    expect(keys(pool(d, catalog, { search: 'crystal rose' }))).toContain(SWAIN);
    expect(keys(pool(d, catalog, { search: 'swain' }))).toEqual([SWAIN]);
  });

  it('All ranked: unranked = 0 and no group', () => {
    const d = eligibleKeys(catalog, 'single', [SWAIN]).reduce((acc, k) => place(acc, k, 't1'), newDraft(catalog, 'single', [SWAIN]));
    expect(pool(d, catalog, { sort: 'rarity' })).toEqual({ grouping: 'rarity', eligible: 11, unranked: 0, matched: 0, groups: [] });
  });

  describe('sorts', () => {
    const full = newDraft(catalog, 'full');
    const names = (v: PoolView): string[] => v.groups.flatMap((g) => g.items.map((c) => asSkin(c).champion.name));

    it('A→Z and Z→A by champion, base first within a champion', () => {
      const az = pool(full, catalog, { sort: 'az' });
      const first = az.groups[0]?.items.slice(0, 2).map((c) => asSkin(c).skin);
      expect(names(az)[0]).toBe('Aatrox');
      expect(first?.[0]?.isBase).toBe(true);
      expect((first?.[1]?.num ?? 0) > 0).toBe(true);
      expect(names(pool(full, catalog, { sort: 'za' }))[0]).toBe('Zyra');
      expect(asSkin(pool(full, catalog, { sort: 'za' }).groups[0]?.items[0]).skin.isBase).toBe(true);
    });

    it('by number of skins, most first', () => {
      const v = pool(newDraft(catalog, 'best'), catalog, { sort: 'skins' });
      const counts = keys(v).map((k) => index.skinsOf.get(k)?.length ?? 0);
      expect(counts[0]).toBe(24);
      expect(counts).toEqual([...counts].sort((a, b) => b - a));
    });

    it('by skin name, bases last', () => {
      const v = pool(multi(), catalog, { sort: 'skin' });
      const items = v.groups.flatMap((g) => g.items);
      expect(items.slice(-2).map((c) => c.key)).toEqual([105000, 50000]);
      expect(asSkin(items[0]).skin.name).toBe('Astronaut Fizz');
    });

    it('Rarity groups from Transcendent to Standard, then Base skins, ignoring Group by champion', () => {
      const v = pool(full, catalog, { sort: 'rarity', group: 'champion' });
      expect(v.grouping).toBe('rarity');
      expect(v.groups.map((g) => g.id)).toEqual([...RARITIES.map((r) => r.id), 'base']);
      expect(v.groups.map((g) => g.label)).toEqual([...RARITIES.map((r) => r.label), 'Base skins']);
      // Transcendent 6 et Ultimate 9 : paliers Immortalized Legend et K/DA ALL OUT Seraphine (D3 révisée).
      expect(v.groups.map((g) => g.items.length)).toEqual([6, 5, 9, 173, 129, 1006, 19, 625, 173]);
    });

    it('Rarity in best mode uses the chosen skin', () => {
      const d = chooseSkin(newDraft(catalog, 'best'), catalog, SWAIN, 50033);
      const v = pool(d, catalog, { sort: 'rarity' });
      expect(v.groups.map((g) => g.id)).toEqual(['mythic', 'base']);
      expect(v.groups[0]?.items.map((c) => c.key)).toEqual([SWAIN]);
    });

    it('a non-base skin with an unknown rarity goes to a last "Unknown rarity" group', () => {
      const other = { ...catalog, skins: catalog.skins.map((s) => (s.id === 50012 ? { ...s, rarityId: null } : s)) };
      const v = pool(newDraft(other, 'single', [SWAIN]), other, { sort: 'rarity' });
      expect(v.groups.at(-1)).toMatchObject({ id: 'unknown', label: 'Unknown rarity' });
      expect(v.groups.at(-1)?.items.map((c) => c.key)).toEqual([50012]);
    });
  });

  describe('rarity filter', () => {
    const full = newDraft(catalog, 'full');

    it('keeps only the chosen rarity (bases never match a rarity)', () => {
      const v = pool(full, catalog, { rarity: 'mythic' });
      expect(v.matched).toBe(173);
      expect(v.groups.flatMap((g) => g.items).every((c) => asSkin(c).skin.rarityId === 'mythic' && !asSkin(c).skin.isBase)).toBe(true);
      expect(v).toMatchObject({ eligible: 2145, unranked: 2145 });
    });

    it('"base" keeps only base skins; null is no filter', () => {
      expect(pool(full, catalog, { rarity: 'base' }).matched).toBe(173);
      expect(pool(full, catalog, { rarity: null }).matched).toBe(2145);
    });

    it('combines with search and sort, and in best mode uses the displayed skin', () => {
      expect(pool(full, catalog, { rarity: 'standard', search: 'annie' }).groups.flatMap((g) => g.items).every((c) => asSkin(c).champion.name === 'Annie')).toBe(true);
      const d = chooseSkin(newDraft(catalog, 'best'), catalog, SWAIN, 50033);
      expect(keys(pool(d, catalog, { rarity: 'mythic' }))).toEqual([SWAIN]);
      expect(pool(d, catalog, { rarity: 'base' }).matched).toBe(172);
    });
  });

  describe('Group by champion', () => {
    it('groups skin-keyed modes by champion, in sort order', () => {
      const v = pool(multi(), catalog, { group: 'champion' });
      expect(v.grouping).toBe('champion');
      expect(v.groups.map((g) => [g.id, g.label, g.items.length])).toEqual([
        ['champion-105', 'Fizz', 14],
        ['champion-50', 'Swain', 11],
      ]);
    });

    it('is ignored in best mode', () => {
      expect(pool(newDraft(catalog, 'best'), catalog, { group: 'champion' }).grouping).toBe('none');
    });
  });
});

describe('resolveCard', () => {
  it('resolves a skin card and a best card with its choice or base', () => {
    const d = chooseSkin(newDraft(catalog, 'best'), catalog, SWAIN, 50012);
    expect(resolveCard(catalog, d, SWAIN)).toMatchObject({ available: true, chosen: true, skin: { id: 50012 }, champion: { name: 'Swain' } });
    expect(resolveCard(catalog, d, FIZZ)).toMatchObject({ available: true, chosen: false, skin: { id: 105000 } });
    expect(resolveCard(catalog, multi(), 105015)).toMatchObject({ available: true, chosen: false, skin: { name: 'Prestige Fuzz Fizz' } });
  });

  it('falls back to the base for a choice of another champion or a missing skin', () => {
    const base = newDraft(catalog, 'best');
    for (const pick of [105015, 50999, 50000]) {
      const d: Draft = { ...base, choice: { [SWAIN]: pick } };
      expect(resolveCard(catalog, d, SWAIN)).toMatchObject({ available: true, chosen: false, skin: { id: 50000 } });
    }
  });

  it('marks keys absent from the catalogue as unavailable', () => {
    expect(resolveCard(catalog, multi(), 50999)).toEqual({ key: 50999, available: false });
    expect(resolveCard(catalog, newDraft(catalog, 'best'), 998)).toEqual({ key: 998, available: false });
    const orphan = { ...catalog, champions: catalog.champions.filter((c) => c.id !== SWAIN) };
    expect(resolveCard(orphan, multi(), 50001)).toEqual({ key: 50001, available: false });
  });

  it('tolerates an inconsistent catalogue: unknown family id, rarity outside the list', () => {
    const other = {
      ...catalog,
      skins: catalog.skins.map((s) => (s.id === 50012 ? { ...s, familyIds: ['ghost-line'], rarityId: 'cosmic' as unknown as null } : s)),
    };
    const d = newDraft(other, 'single', [SWAIN]);
    expect(keys(pool(d, other, { search: 'ghost line' }))).toEqual([50012]);
    const byRarity = pool(d, other, { sort: 'rarity' });
    expect(byRarity.groups.at(-1)).toMatchObject({ id: 'cosmic', label: 'cosmic' });
    expect(keys(pool(d, other, { sort: 'skins' }))).toHaveLength(11);
  });

  it('skips eligible keys that cannot be resolved instead of crashing', () => {
    const orphan = { ...catalog, champions: catalog.champions.filter((c) => c.id !== SWAIN) };
    expect(pool(newDraft(catalog, 'multi', [SWAIN, FIZZ]), orphan)).toMatchObject({ eligible: 25, unranked: 25, matched: 14 });
  });
});
