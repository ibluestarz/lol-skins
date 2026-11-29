import { describe, expect, it } from 'vitest';
import { imageUrl } from '../../src/catalog/images.ts';
import { BASE_SKIN_NAME, type Catalog } from '../../src/catalog/schema.ts';
import { buildReference, buildReferenceIds } from './reference.ts';
import { buildCatalog } from './build.ts';
import { FIZZ_IDS, SWAIN_IDS, fixture, realFamilyMap, realOverrides } from './test-helpers.ts';
import { validateCatalog } from './validate.ts';

const build = (data = fixture(), overrides = realOverrides()) =>
  buildCatalog({
    version: '16.23.1',
    cdragonPatch: '16.23',
    locale: 'en_US',
    full: data.full,
    index: data.index,
    cdSkins: data.cdSkins,
    skinlines: data.cdSkinlines,
    familyMap: realFamilyMap(),
    overrides,
  });

const skinsOf = (c: Catalog, alias: string) => {
  const champ = c.champions.find((x) => x.alias === alias);
  return c.skins.filter((s) => s.championId === champ?.id);
};
const champ = (c: Catalog, alias: string) => c.champions.find((x) => x.alias === alias) as Catalog['champions'][number];

describe('buildCatalog (fixture réelle 16.23.1)', () => {
  it('scénario 1 : Swain et Fizz ont chacun exactement une base et toutes leurs entrées non chroma', () => {
    const { catalog, errors } = build();
    expect(errors).toEqual([]);
    for (const [alias, ids] of [['Swain', SWAIN_IDS], ['Fizz', FIZZ_IDS]] as const) {
      const skins = skinsOf(catalog, alias);
      expect(skins.map((s) => s.id)).toEqual(ids);
      expect(skins.filter((s) => s.isBase)).toEqual([{ id: ids[0], championId: champ(catalog, alias).id, num: 0, name: BASE_SKIN_NAME, isBase: true, rarityId: null, familyIds: [] }]);
    }
  });

  it('convertit les IDs Data Dragon en entiers (gaps G04)', () => {
    const { catalog } = build();
    expect(catalog.skins.every((s) => Number.isInteger(s.id))).toBe(true);
    expect(catalog.champions.map((c) => c.id)).toEqual([9, 50, 105, 147]);
  });

  it('exclut les chromas (parentSkin) ; chaque palier devient une entrée (T01 D3 révisée le 29/11)', () => {
    const data = fixture();
    const { catalog, stats } = build(data);
    const all = Object.values(data.full.data).flatMap((c) => c.skins);
    expect(stats.ddEntries).toBe(all.length);
    expect(stats.chromas).toBe(all.filter((s) => s.parentSkin !== undefined).length);
    expect(stats.chromas).toBeGreaterThan(0);
    expect(stats.tiers.map((t) => [t.id, t.of])).toEqual([[147002, 147001], [147003, 147001]]);
    expect([147001, 147002, 147003].every((id) => catalog.skins.some((s) => s.id === id))).toBe(true);
    expect(stats.retained).toBe(stats.ddEntries - stats.chromas);
    // Absents de CommunityDragon : rareté et gammes héritées du palier de départ.
    const seraphine = (id: number) => catalog.skins.find((s) => s.id === id);
    expect(seraphine(147002)).toMatchObject({ rarityId: seraphine(147001)?.rarityId, familyIds: ['kda'] });
    expect(seraphine(147003)).toMatchObject({ rarityId: seraphine(147001)?.rarityId, familyIds: ['kda'] });
    expect(stats.cdOnly).toBe(1);
  });

  it("retient exactement les entrées de l'implémentation de référence T01", () => {
    const data = fixture();
    expect(build(data).catalog.skins.map((s) => s.id)).toEqual(buildReferenceIds(data.full, data.cdSkins));
  });

  it('produit un catalogue valide et une empreinte indépendante de l’ordre des sources', () => {
    const a = build();
    expect(validateCatalog(a.catalog)).toMatchObject({ errors: [], warnings: [] });
    const data = fixture();
    data.full.data = Object.fromEntries(Object.entries(data.full.data).reverse());
    for (const c of Object.values(data.full.data)) c.skins.reverse();
    expect(build(data).catalog.contentHash).toBe(a.catalog.contentHash);
  });

  it('scénario 2 : les URL utilisent les num à trous, et la casse sourcée de G11', () => {
    const { catalog } = build();
    const swain = champ(catalog, 'Swain');
    const nums = skinsOf(catalog, 'Swain').map((s) => s.num);
    expect(nums).toEqual([0, 1, 2, 3, 4, 11, 12, 21, 32, 33, 42]);
    const s42 = skinsOf(catalog, 'Swain').find((s) => s.num === 42) as Catalog['skins'][number];
    expect(imageUrl(swain, s42, 'loading')).toBe('https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Swain_42.jpg');
    expect(imageUrl(swain, s42, 'splash')).toBe('https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Swain_42.jpg');
    const fiddle = champ(catalog, 'Fiddlesticks');
    const f9 = catalog.skins.find((s) => s.id === 9009) as Catalog['skins'][number];
    expect(f9.imageAlias).toEqual({ loading: 'FiddleSticks' });
    expect(imageUrl(fiddle, f9, 'loading')).toMatch(/\/loading\/FiddleSticks_9\.jpg$/);
    expect(imageUrl(fiddle, f9, 'splash')).toMatch(/\/splash\/Fiddlesticks_9\.jpg$/);
    expect(catalog.skins.filter((s) => s.imageAlias).map((s) => s.id)).toEqual([9009, 9027, 9037, 9046]);
  });

  it('signale un correctif visant un skin inconnu ou en double', () => {
    const o = realOverrides();
    o.imageAlias.push({ skinId: 9999, kind: 'loading', alias: 'X', source: 's' }, { ...(o.imageAlias[0] as (typeof o.imageAlias)[number]) });
    const { errors } = build(fixture(), o);
    expect(errors).toEqual(expect.arrayContaining([expect.stringContaining('9999:loading'), expect.stringContaining('double pour 9009:loading')]));
  });

  it('signale une version ou une liste de champions incohérentes entre les fichiers Data Dragon', () => {
    const data = fixture();
    data.index.version = '16.22.1';
    delete data.index.data.Fizz;
    const { errors } = build(data);
    expect(errors).toEqual(expect.arrayContaining([expect.stringContaining('champion.json : version 16.22.1'), expect.stringContaining('105:Fizz')]));
  });

  it('T06 : rareté et familles depuis CommunityDragon, par ID (Swain, Fizz, K/DA, Star Guardian)', () => {
    const { catalog, reconcile } = build();
    const s = (id: number) => catalog.skins.find((x) => x.id === id) as Catalog['skins'][number];
    // docs/regles.md §6 : 50011 et 50033 Mythic, 105015 et 105025 Mythic, 50001 Standard.
    expect([50011, 50033, 105015, 105025].map((id) => s(id).rarityId)).toEqual(['mythic', 'mythic', 'mythic', 'mythic']);
    expect(s(50001).rarityId).toBe('standard');
    expect(s(50032).familyIds).toEqual(['chosen-of-the-wolf']);
    expect(s(147001).familyIds).toEqual(['kda']);
    // K/DA ALL OUT Seraphine : ses trois paliers comptent (D3 révisée), un seul champion.
    expect(catalog.families.find((f) => f.id === 'kda')).toEqual({ id: 'kda', name: 'K/DA', skinCount: 3, championCount: 1, pinned: true, listed: true });
    expect(catalog.skins.filter((x) => x.isBase).every((x) => x.rarityId === null && x.familyIds.length === 0)).toBe(true);
    expect(catalog.families).toHaveLength(realFamilyMap().families.length);
    expect(reconcile).toMatchObject({ namesVerified: true, unknownLines: [], unknownRarities: [], missingFromCd: [], staleMapLines: [], nameDiffs: [], unmappedKnownLines: [] });
  });

  it('T06 : rareté et familles identiques à la référence T01', () => {
    const data = fixture();
    const ref = buildReference(data.full, data.cdSkins, realFamilyMap());
    const { catalog } = build(data);
    expect(catalog.skins.map((s) => [s.id, s.rarityId, s.familyIds])).toEqual(ref.skins.map((s) => [s.skinId, s.rarityId, s.familyIds]));
    expect(catalog.families.map((f) => ({ id: f.id, skinCount: f.skinCount, championCount: f.championCount, pinned: f.pinned, listed: f.listed }))).toEqual(ref.families);
  });

  it('refuse une source mal formée', () => {
    const data = fixture();
    (data.full.data.Swain as { skins: unknown[] }).skins[0] = { id: 'abc', num: 0, name: 'default' };
    expect(() => build(data)).toThrow(/championFull\.json/);
  });
});
