import { describe, expect, it } from 'vitest';
import { FAMILY_THRESHOLD } from '../../src/catalog/schema.ts';
import { type FamilyMap, checkFamilyMap, computeFamilies, reconcileWarnings } from './families.ts';
import { realFamilyMap } from './test-helpers.ts';

interface CdSkin { id: number | string; rarity?: string; isLegacy?: boolean; skinLines?: { id: number | string }[] | null }

/** Un skin hors base par champion (championId 1..n), tous dans la ligne `line`. */
const skinsOn = (line: number, champions: number, perChampion = 1, from = 1): { skins: { id: number; championId: number; name: string; isBase: boolean }[]; cd: CdSkin[] } => {
  const skins = [];
  const cd: CdSkin[] = [];
  for (let c = from; c < from + champions; c++) {
    for (let n = 1; n <= perChampion; n++) {
      const id = c * 1000 + line * 10 + n;
      skins.push({ id, championId: c, name: `Skin ${id}`, isBase: false });
      cd.push({ id, rarity: 'kEpic', skinLines: [{ id: line }] });
    }
  }
  return { skins, cd };
};

const mapOf = (families: FamilyMap['families'], ignoredLines: FamilyMap['ignoredLines'] = []): FamilyMap => ({
  validatedAt: '2026-11-27',
  cdragonPatch: '16.23',
  families,
  ignoredLines,
});

const run = (skins: { id: number; championId: number; name: string; isBase: boolean }[], cd: CdSkin[], map: FamilyMap, skinlines: unknown = null) =>
  computeFamilies({
    version: '16.23.1',
    cdragonPatch: '16.23',
    skins,
    cdSkins: Object.fromEntries(cd.map((s) => [String(s.id), s])),
    skinlines,
    map,
  });

describe('computeFamilies — seuil de 6 champions', () => {
  it('scénario 1 : 5 champions (même avec 12 skins) masquée, 6 champions proposée', () => {
    const five = skinsOn(1, 5, 3); // 15 skins, 5 champions
    const six = skinsOn(2, FAMILY_THRESHOLD, 1, 100);
    const r = run([...five.skins, ...six.skins], [...five.cd, ...six.cd], mapOf([
      { id: 'five', name: 'Five', lines: [1] },
      { id: 'six', name: 'Six', lines: [2] },
    ]));
    expect(r.families).toEqual([
      { id: 'five', name: 'Five', skinCount: 15, championCount: 5, pinned: false, listed: false },
      { id: 'six', name: 'Six', skinCount: 6, championCount: 6, pinned: false, listed: true },
    ]);
  });

  it('scénario 2 : K/DA à 5 champions est proposé (pinned)', () => {
    const kda = skinsOn(91, 5, 4);
    const r = run(kda.skins, kda.cd, mapOf([{ id: 'kda', name: 'K/DA', lines: [91], pinned: true }]));
    expect(r.families[0]).toMatchObject({ id: 'kda', championCount: 5, pinned: true, listed: true });
  });

  it('scénario 4 : un skin dans K/DA et K/DA ALL OUT compte une seule fois dans kda', () => {
    const skins = [{ id: 103028, championId: 103, name: 'K/DA ALL OUT Ahri', isBase: false }, { id: 103015, championId: 103, name: 'K/DA Ahri', isBase: false }];
    const cd = [{ id: 103028, rarity: 'kEpic', skinLines: [{ id: 91 }, { id: 9001 }] }, { id: 103015, rarity: 'kEpic', skinLines: [{ id: 91 }] }];
    const r = run(skins, cd, mapOf([{ id: 'kda', name: 'K/DA', lines: [91, 9001], pinned: true }]));
    expect(r.familyIdsOf.get(103028)).toEqual(['kda']);
    expect(r.families[0]).toMatchObject({ skinCount: 2, championCount: 1 });
    expect(r.reconcile.multiFamilySkins).toEqual([]);
  });

  it('les saisons Star Guardian sont réunies par ID, et un skin dans deux familles compte dans chacune', () => {
    const s1 = skinsOn(19, 3, 1, 1);
    const s4 = skinsOn(161, 3, 1, 10);
    const both = { id: 56007, championId: 56, name: 'Old God Nocturne', isBase: false };
    const r = run([...s1.skins, ...s4.skins, both], [...s1.cd, ...s4.cd, { id: 56007, rarity: 'kEpic', skinLines: [{ id: 58 }, { id: 92 }] }], mapOf([
      { id: 'coven', name: 'Coven', lines: [92] },
      { id: 'elderwood', name: 'Elderwood', lines: [58] },
      { id: 'star-guardian', name: 'Star Guardian', lines: [19, 20, 119, 161] },
    ]));
    expect(r.families.find((f) => f.id === 'star-guardian')).toMatchObject({ skinCount: 6, championCount: 6, listed: true });
    expect(r.familyIdsOf.get(56007)).toEqual(['coven', 'elderwood']);
    expect(r.reconcile.multiFamilySkins).toEqual([{ skinId: 56007, name: 'Old God Nocturne', familyIds: ['coven', 'elderwood'] }]);
  });

  it('Program et PROJECT, World Champions et World Championship restent distincts (table réelle)', () => {
    const map = realFamilyMap();
    const owner = (line: number) => map.families.find((f) => f.lines?.includes(line))?.id;
    expect([owner(17), owner(18)]).toEqual(['program', 'project']);
    expect(owner(8)).toBe('world-championship');
    expect([1, 2, 75, 232].map(owner)).toEqual(['world-champions', 'world-champions', 'world-champions', 'world-champions']);
    expect([19, 20, 119, 161].map(owner)).toEqual(['star-guardian', 'star-guardian', 'star-guardian', 'star-guardian']);
    expect(owner(91)).toBe('kda');
    expect(map.families.find((f) => f.id === 'kda')?.pinned).toBe(true);
    expect(checkFamilyMap(map)).toEqual([]);
  });

  it('les bases n’ont ni rareté ni famille, même si CommunityDragon leur donne des lignes', () => {
    const r = run([{ id: 1000, championId: 1, name: 'Base skin', isBase: true }], [{ id: 1000, rarity: 'kNoRarity', skinLines: [{ id: 1 }] }], mapOf([{ id: 'a', name: 'A', lines: [1] }]));
    expect(r.rarityOf.get(1000)).toBeNull();
    expect(r.familyIdsOf.get(1000)).toEqual([]);
    expect(r.families[0]?.skinCount).toBe(0);
  });

  it('Legacy vient du champ isLegacy, indépendamment des lignes (étape 4 bis)', () => {
    const skins = [{ id: 1001, championId: 1, name: 'A', isBase: false }, { id: 1002, championId: 1, name: 'B', isBase: false }];
    const cd = [{ id: 1001, rarity: 'kEpic', isLegacy: true, skinLines: [{ id: 167 }] }, { id: 1002, rarity: 'kEpic', isLegacy: false, skinLines: [{ id: 167 }] }];
    const r = run(skins, cd, mapOf([{ id: 'legacy', name: 'Legacy', flag: 'isLegacy' }], [{ id: 167, reason: 'G08' }]));
    expect(r.familyIdsOf.get(1001)).toEqual(['legacy']);
    expect(r.familyIdsOf.get(1002)).toEqual([]);
    expect(r.reconcile.ignoredLines).toEqual([{ lineId: 167, reason: 'G08', skins: 2 }]);
  });
});

describe('computeFamilies — rapprochement, jamais deviner', () => {
  it('scénario 5 : une ligne inconnue va au rapport et n’est rattachée à aucune famille', () => {
    const r = run([{ id: 1001, championId: 1, name: 'New', isBase: false }], [{ id: 1001, rarity: 'kEpic', skinLines: [{ id: 999 }] }], mapOf([{ id: 'a', name: 'A', lines: [1] }]), [{ id: 1, name: 'A' }, { id: 999, name: 'Brand New' }]);
    expect(r.familyIdsOf.get(1001)).toEqual([]);
    expect(r.reconcile.unknownLines).toEqual([{ lineId: 999, name: 'Brand New', skins: [1001] }]);
    expect(r.reconcile.unmappedKnownLines).toEqual([{ lineId: 999, name: 'Brand New' }]);
    expect(r.coverage).toMatchObject({ nonBaseSkins: 1, mappedSkins: 0, coverage: 0, unknownLines: [999] });
    expect(reconcileWarnings(r.reconcile).join('\n')).toMatch(/ligne CommunityDragon inconnue 999 « Brand New »/);
  });

  it('une rareté inconnue ou un skin absent de CommunityDragon donnent null et une entrée de rapport', () => {
    const skins = [{ id: 1001, championId: 1, name: 'X', isBase: false }, { id: 1002, championId: 1, name: 'Y', isBase: false }];
    const r = run(skins, [{ id: 1001, rarity: 'kSuperRare', skinLines: null }], mapOf([{ id: 'a', name: 'A', lines: [1] }]));
    expect(r.rarityOf.get(1001)).toBeNull();
    expect(r.rarityOf.get(1002)).toBeNull();
    expect(r.reconcile.unknownRarities).toEqual([{ skinId: 1001, name: 'X', value: 'kSuperRare' }]);
    expect(r.reconcile.missingFromCd).toEqual([{ skinId: 1002, name: 'Y' }]);
    expect(r.reconcile.totals.rarityNull).toBe(2);
  });

  it('normalise : skinLines null → [], IDs en chaîne → entiers, noms de lignes trimés', () => {
    const r = run(
      [{ id: 1001, championId: 1, name: 'X', isBase: false }, { id: 1002, championId: 1, name: 'Y', isBase: false }],
      [{ id: '1001', rarity: 'kRare', skinLines: [{ id: '1' }] }, { id: 1002, rarity: 'kRare', skinLines: null }],
      mapOf([{ id: 'a', name: 'Alpha', lines: [1] }]),
      [{ id: '1', name: '  Alpha ' }],
    );
    expect(r.familyIdsOf.get(1001)).toEqual(['a']);
    expect(r.rarityOf.get(1001)).toBe('rare');
    expect(r.reconcile.totals.withoutLines).toBe(1);
    expect(r.reconcile.nameDiffs).toEqual([]);
  });

  it('signale un nom de famille différent de skinlines.json sans note, et une ligne de la table disparue', () => {
    const r = run([], [], mapOf([{ id: 'a', name: 'Alpha', lines: [1] }, { id: 'b', name: 'Beta', lines: [2] }, { id: 'c', name: 'Gamma', lines: [3], note: 'renommée' }]), [{ id: 1, name: 'alpha' }, { id: 3, name: 'gamma' }]);
    expect(r.reconcile.nameDiffs).toEqual([{ familyId: 'a', mapName: 'Alpha', cdName: 'alpha' }]);
    expect(r.reconcile.staleMapLines).toEqual([{ lineId: 2, familyId: 'b' }]);
  });

  it('repli : sans skinlines.json, les familles restent calculées et namesVerified est faux', () => {
    const six = skinsOn(2, 6);
    const r = run(six.skins, six.cd, mapOf([{ id: 'six', name: 'Six', lines: [2] }]), null);
    expect(r.families[0]).toMatchObject({ championCount: 6, listed: true });
    expect(r.coverage).toMatchObject({ namesVerified: false, mapValidatedAt: '2026-11-27', mapPatch: '16.23', coverage: 1 });
    expect(reconcileWarnings(r.reconcile)[0]).toMatch(/skinlines\.json indisponible/);
  });
});

describe('checkFamilyMap', () => {
  it('refuse une ligne dans deux familles, une famille en double, une ligne ignorée et rattachée, un ordre instable', () => {
    const errors = checkFamilyMap(mapOf(
      [{ id: 'b', name: 'B', lines: [1] }, { id: 'a', name: 'A', lines: [1, 2] }, { id: 'a', name: 'A2', lines: [3] }],
      [{ id: 2, reason: 'x' }],
    ));
    expect(errors).toEqual(expect.arrayContaining([
      expect.stringContaining('famille a en double'),
      expect.stringContaining('non triées'),
      expect.stringContaining('ligne 1 dans b et a'),
      expect.stringContaining('ligne 2 à la fois ignorée et dans a'),
    ]));
  });
});
