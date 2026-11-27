import { describe, expect, it } from 'vitest';
import type { Catalog } from '../../src/catalog/schema.ts';
import { syntheticCatalog, withHash } from './test-helpers.ts';
import { type RulesFixture, validateCatalog } from './validate.ts';

/** 20 champions × 10 entrées = 200 entrées. */
const base = (): Catalog => syntheticCatalog(20, 10);
const edit = (fn: (c: Catalog) => void): Catalog => {
  const c = structuredClone(base());
  fn(c);
  return withHash(c);
};
const dropSkins = (c: Catalog, n: number): Catalog => withHash({ ...c, skins: c.skins.filter((s) => s.num < 9 || s.championId > n) });

describe('validateCatalog : invariants', () => {
  it('accepte un catalogue conforme', () => {
    expect(validateCatalog(base())).toMatchObject({ errors: [], warnings: [] });
  });

  it.each<[string, (c: Catalog) => void, RegExp]>([
    ['skinId en double', (c) => { c.skins.splice(2, 0, { ...(c.skins[1] as Catalog['skins'][number]) }); }, /skinId en double : 1001/],
    ['deux bases', (c) => { Object.assign(c.skins[1] as object, { isBase: true, num: 0, name: 'Base skin', id: 1001 }); }, /plusieurs bases : 1/],
    ['aucune base', (c) => { c.skins.shift(); }, /sans base : Champ1/],
    ['skin orphelin', (c) => { (c.skins[5] as { championId: number }).championId = 99; }, /champion inconnu : 1005/],
    ['isBase incohérent', (c) => { (c.skins[3] as { isBase: boolean }).isBase = true; }, /isBase ≠ \(num === 0\) : 1003/],
    ['base mal nommée', (c) => { (c.skins[0] as { name: string }).name = 'default'; }, /base non nommée/],
    ['champion en double', (c) => { c.champions.push({ ...(c.champions[0] as Catalog['champions'][number]) }); }, /championId en double : 1/],
    ['ordre non trié', (c) => { c.skins.reverse(); }, /skins non triés/],
    ['num en double', (c) => { (c.skins[2] as { num: number }).num = 1; }, /num en double/],
  ])('refuse : %s', (_, fn, re) => {
    expect(validateCatalog(edit(fn)).errors.join('\n')).toMatch(re);
  });

  it('refuse les espaces de clés qui se chevauchent (championId ≥ 1000, skinId < 1000)', () => {
    const c = edit((x) => { (x.champions[0] as { id: number }).id = 1000; (x.skins[0] as { id: number }).id = 999; });
    expect(validateCatalog(c).errors.join('\n')).toMatch(/champions\.0\.id[\s\S]*skins\.0\.id/);
  });

  it('refuse une empreinte qui ne correspond pas au contenu', () => {
    const c = base();
    expect(validateCatalog({ ...c, skins: c.skins.slice(0, -1) }).errors.join('\n')).toMatch(/contentHash .* ne correspond pas/);
  });

  it('refuse un champ inconnu (schéma strict)', () => {
    expect(validateCatalog({ ...base(), extra: 1 }).errors.join('\n')).toMatch(/schéma/);
  });

  it('signale sans bloquer une entrée hors relation skinId = championId × 1000 + num', () => {
    const r = validateCatalog(edit((c) => { (c.skins[9] as { id: number }).id = 1500; }));
    expect(r.errors).toEqual([]);
    expect(r.warnings.join('\n')).toMatch(/1500/);
  });
});

describe('validateCatalog : comparaison au catalogue précédent', () => {
  it('scénario 3 : une baisse de 5 % des entrées fait échouer la validation', () => {
    const prev = base();
    const next = dropSkins(prev, 10); // 10 entrées sur 200
    const r = validateCatalog(next, { previous: prev });
    expect(r.diff?.skinDelta).toBeCloseTo(-0.05);
    expect(r.errors.join('\n')).toMatch(/baisse de 5\.00 %/);
  });

  it('une baisse de 0,5 % passe, et les entrées disparues sont signalées', () => {
    const prev = base();
    const r = validateCatalog(dropSkins(prev, 1), { previous: prev });
    expect(r.errors).toEqual([]);
    expect(r.warnings.join('\n')).toMatch(/entrées disparues .*: 1009/);
  });

  it('un champion disparu fait échouer la validation', () => {
    const prev = syntheticCatalog(200, 10);
    const next = withHash({ ...prev, champions: prev.champions.slice(1), skins: prev.skins.filter((s) => s.championId !== 1) });
    expect(validateCatalog(next, { previous: prev }).errors.join('\n')).toMatch(/champions disparus .*: 1/);
  });

  it('les ajouts passent et sont listés', () => {
    const prev = dropSkins(base(), 20);
    const r = validateCatalog(base(), { previous: prev });
    expect(r.errors).toEqual([]);
    expect(r.diff?.skinsAdded).toHaveLength(20);
  });

  it('une version antérieure au catalogue publié est signalée', () => {
    const r = validateCatalog(syntheticCatalog(20, 10, '16.9.1'), { previous: syntheticCatalog(20, 10, '16.10.1') });
    expect(r.warnings.join('\n')).toMatch(/antérieure/);
  });
});

describe('validateCatalog : fixture T01', () => {
  const fixture = (over: Partial<RulesFixture['totals']> = {}): RulesFixture => ({
    totals: { ddragonVersion: '16.23.1', champions: 20, entries: 200, bases: 20, ...over },
    details: { swain: [], fizz: [] },
  });
  it('à version égale, les totaux doivent correspondre', () => {
    expect(validateCatalog(base(), { fixture: fixture() }).errors).toEqual([]);
    expect(validateCatalog(base(), { fixture: fixture({ entries: 201 }) }).errors.join('\n')).toMatch(/201 entrées attendues/);
  });
  it("à version différente, la fixture n'est pas appliquée", () => {
    expect(validateCatalog(base(), { fixture: fixture({ ddragonVersion: '16.22.1', entries: 1 }) }).errors).toEqual([]);
  });
});
