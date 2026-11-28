import { describe, expect, it } from 'vitest';
import { catalog, FIZZ, SWAIN } from './__fixtures__/catalog.ts';
import {
  type Catalog,
  chooseSkin,
  DEFAULT_TIERS,
  DRAFT_SCHEMA_VERSION,
  eligibleFor,
  migrateDraft,
  MIGRATIONS,
  newDraft,
  place,
  pool,
  rankedKeys,
  storedRankedCount,
  toStored,
  type Draft,
} from './index.ts';

/** Catalogue « v2 » d'E7 : un skin retiré, un skin ajouté, une nouvelle version Data Dragon. */
const REMOVED = 105015; // Prestige Fuzz
const ADDED = 105099;
const v2: Catalog = {
  ...catalog,
  version: '16.24.1',
  skins: [
    ...catalog.skins.filter((s) => s.id !== REMOVED),
    { id: ADDED, championId: FIZZ, num: 99, name: 'Brand New Fizz', isBase: false, rarityId: 'epic', familyIds: [] },
  ],
};

function rankedSingle(): Draft {
  let d = newDraft(catalog, 'single', [FIZZ]);
  d = place(d, 105000, 't1');
  d = place(d, REMOVED, 't1');
  d = place(d, 105004, 't2');
  return d;
}

const ok = (r: ReturnType<typeof migrateDraft>) => {
  if (!r.ok) throw new Error(`migration failed: ${JSON.stringify(r.issue)}`);
  return r;
};

describe('migrateDraft — same catalog', () => {
  it('round-trips a stored draft unchanged', () => {
    const d = rankedSingle();
    const r = ok(migrateDraft('single:105', JSON.parse(JSON.stringify(toStored(d))), catalog));
    expect(r.draft).toEqual(d);
    expect(r.report).toEqual({ fromCatalog: null, fromSchema: 1, unavailable: 0, lostChoices: 0, repaired: 0, ranked: 3, changed: false });
  });

  it('a fresh draft has no imposed ranking', () => {
    const r = ok(migrateDraft('full:all', toStored(newDraft(catalog, 'full')), catalog));
    expect(rankedKeys(r.draft)).toEqual([]);
    expect(r.draft.tiers.map((t) => t.label)).toEqual(DEFAULT_TIERS.map((t) => t.label));
    expect(pool(r.draft, catalog).unranked).toBe(eligibleFor(catalog, r.draft).length);
  });
});

describe('migrateDraft — patch change (E7)', () => {
  it('keeps positions; a removed key becomes unavailable in place; a new key arrives in the reserve', () => {
    const d = rankedSingle();
    const r = ok(migrateDraft('single:105', toStored(d), v2));
    expect(r.draft.tiers.map((t) => t.items)).toEqual(d.tiers.map((t) => t.items));
    expect(r.draft.catalogVersion).toBe('16.24.1');
    expect(r.report.fromCatalog).toBe('16.23.1');
    expect(r.report.unavailable).toBe(1);
    expect(r.report.changed).toBe(true);
    const view = pool(r.draft, v2);
    const reserve = view.groups.flatMap((g) => g.items.map((c) => c.key));
    expect(reserve).toContain(ADDED);
    expect(reserve).not.toContain(REMOVED);
  });

  it('keeps best-skin choices, even one whose skin left the catalog', () => {
    let d = newDraft(catalog, 'best');
    d = place(d, FIZZ, 't1');
    d = place(d, SWAIN, 't2', 0);
    d = chooseSkin(d, catalog, FIZZ, REMOVED);
    d = chooseSkin(d, catalog, SWAIN, 50011);
    const r = ok(migrateDraft('best:all', toStored(d), v2));
    expect(r.draft.choice).toEqual({ [FIZZ]: REMOVED, [SWAIN]: 50011 });
    expect(rankedKeys(r.draft)).toEqual([FIZZ, SWAIN]);
    expect(r.report.lostChoices).toBe(1);
    expect(r.report.unavailable).toBe(0);
  });
});

describe('migrateDraft — damaged data is repaired, never thrown', () => {
  it('drops duplicates, foreign keys, junk values, and repairs tier ids, labels and colours', () => {
    const raw = {
      schemaVersion: 1,
      catalogVersion: '16.23.1',
      title: '',
      tiers: [
        { id: 't1', label: '  ', color: 'red', items: [105000, 105000, 'x', 50, 105004] },
        { id: 't1', label: 'B', color: '#b6d58f', items: [105004, 105001] },
        { id: 7, label: 'C', color: '#86C8DA', items: [] },
      ],
      choice: { 105: 105004 },
    };
    const r = ok(migrateDraft('single:105', raw, catalog));
    expect(r.draft.tiers.map((t) => t.items)).toEqual([[105000, 105004], [105001], []]);
    expect(r.draft.tiers.map((t) => t.label)).toEqual(['S', 'B', 'C']);
    expect(r.draft.tiers.map((t) => t.color)).toEqual(['#E9A07A', '#B6D58F', '#86C8DA']);
    expect(new Set(r.draft.tiers.map((t) => t.id)).size).toBe(3);
    expect(r.draft.title).toBe('Fizz skins');
    expect(r.draft.choice).toEqual({});
    expect(r.report.repaired).toBeGreaterThanOrEqual(5);
  });

  it('cleans malformed choices in best', () => {
    const raw = { ...toStored(newDraft(catalog, 'best')), choice: { 105: 105004, abc: 1, 50: 'x', 0: 1000 } };
    expect(ok(migrateDraft('best:all', raw, catalog)).draft.choice).toEqual({ 105: 105004 });
  });

  it('refuses what it cannot read, with a reason', () => {
    const good = toStored(newDraft(catalog, 'full'));
    expect(migrateDraft('nope', good, catalog)).toMatchObject({ ok: false, issue: { code: 'bad-key' } });
    expect(migrateDraft('lines:no-such-line', good, catalog)).toMatchObject({ ok: false, issue: { code: 'scope' } });
    expect(migrateDraft('multi:105+50', good, catalog)).toMatchObject({ ok: false, issue: { code: 'non-canonical-key', canonical: 'multi:50+105' } });
    expect(migrateDraft('multi:105+105', good, catalog)).toMatchObject({ ok: false, issue: { code: 'non-canonical-key', canonical: 'single:105' } });
    expect(migrateDraft('full:all', { tiers: 'x' }, catalog)).toMatchObject({ ok: false, issue: { code: 'invalid' } });
    expect(migrateDraft('full:all', null, catalog)).toMatchObject({ ok: false, issue: { code: 'invalid' } });
    expect(migrateDraft('full:all', { ...good, schemaVersion: DRAFT_SCHEMA_VERSION + 1 }, catalog)).toMatchObject({
      ok: false,
      issue: { code: 'newer-schema' },
    });
  });

  it('has a migration for every schema before the current one', () => {
    for (let v = 1; v < DRAFT_SCHEMA_VERSION; v++) expect(MIGRATIONS[v]).toBeTypeOf('function');
  });
});

describe('storedRankedCount', () => {
  it('counts distinct ranked keys without a catalog', () => {
    expect(storedRankedCount(toStored(rankedSingle()))).toBe(3);
    expect(storedRankedCount({ schemaVersion: 1, tiers: [{ id: 'a', label: 'S', color: '#000000', items: [1000, 1000] }, { id: 'b', label: 'A', color: '#000000', items: [1000, 1001] }] })).toBe(2);
    expect(storedRankedCount('junk')).toBe(0);
  });
});
