import { describe, expect, it } from 'vitest';
import * as ref from '../../scripts/rules-examples.mjs';
import { RARITY_IDS } from '../catalog/schema.ts';
import { catalog, FIZZ, fixture, NOCTURNE, SWAIN } from './__fixtures__/catalog.ts';
import { indexCatalog, type Selection } from './model.ts';
import {
  canonicalize,
  defaultTitle,
  DRAFT_KEY_RE,
  draftKey,
  eligibleFor,
  eligibleKeys,
  parseDraftKey,
  ScopeError,
  scopeStats,
  tryCanonicalize,
} from './scope.ts';

const index = indexCatalog(catalog);
const skinsOf = (id: number): number[] => (index.skinsOf.get(id) ?? []).map((s) => s.id);

describe('T01 fixture replayed on the T05 + T06 catalogue (docs/regles.md §6)', () => {
  it('has the fixture totals', () => {
    expect(catalog.champions).toHaveLength(fixture.totals.champions);
    expect(catalog.skins).toHaveLength(fixture.totals.entries);
    expect(catalog.skins.filter((s) => s.isBase)).toHaveLength(fixture.totals.bases);
    for (const [rarity, n] of Object.entries(fixture.totals.byRarity)) {
      expect(catalog.skins.filter((s) => s.rarityId === rarity), rarity).toHaveLength(n);
    }
  });

  it('replays 15 examples', () => {
    expect(fixture.examples).toHaveLength(15);
  });

  it.each(fixture.examples.map((e) => [`${e.label} ${JSON.stringify(e.input)}`, e] as const))('%s', (_, e) => {
    const sel = canonicalize(catalog, e.mode, e.input);
    expect(draftKey(sel)).toBe(e.key);
    expect(scopeStats(catalog, sel)).toEqual({ cards: e.cards, champions: e.champions, bases: e.bases });
    expect(eligibleKeys(catalog, e.mode, e.input)).toHaveLength(e.cards);
  });
});

describe('eligibleKeys matches the reference implementation (scripts/rules-examples.mjs)', () => {
  // Le catalogue T05 adapté à la forme de la référence (championId / skinId).
  const refCatalog = {
    champions: catalog.champions.map((c) => ({ championId: c.id })),
    skins: catalog.skins.map((s) => ({ ...s, skinId: s.id })),
    families: catalog.families,
  };
  const cases: [string, (number | string)[]][] = [
    ['full', []],
    ['best', []],
    ...catalog.champions.map((c): [string, number[]] => ['single', [c.id]]),
    ['multi', catalog.champions.slice(0, 40).map((c) => c.id)],
    ...catalog.families.map((f): [string, string[]] => ['lines', [f.id]]),
    ['lines', catalog.families.map((f) => f.id)],
    ...RARITY_IDS.map((r): [string, string[]] => ['rarity', [r]]),
    ['rarity', [...RARITY_IDS]],
    // Doublons mixtes chaîne / nombre (référence corrigée en ee71e79).
    ['single', ['105', 105]],
    ['multi', ['105', 50, 105]],
  ];

  it(`agrees on ${cases.length} selections (every champion, family and rarity)`, () => {
    for (const [mode, scope] of cases) {
      expect([...eligibleKeys(catalog, mode, scope)], `${mode}:${scope.join('+')}`).toEqual(ref.eligibleKeys(refCatalog, mode, scope));
      expect(draftKey(canonicalize(catalog, mode, scope))).toBe(ref.draftKey(refCatalog, mode, scope));
    }
  });

  it('uses the same grammar', () => {
    expect(DRAFT_KEY_RE.source).toBe(ref.DRAFT_KEY_RE.source);
  });
});

describe('scenarios and §9 checks', () => {
  it('Swain + Fizz: exact sum with two bases', () => {
    const keys = eligibleKeys(catalog, 'multi', [SWAIN, FIZZ]);
    expect(keys).toEqual([...skinsOf(SWAIN), ...skinsOf(FIZZ)].sort((a, b) => a - b));
    expect(keys).toHaveLength(25);
    expect(keys.filter((k) => index.skins.get(k)?.isBase)).toEqual([50000, 105000]);
  });

  it('keys are independent of order, deduplicated and numerically sorted', () => {
    const key = (mode: string, scope: (number | string)[]): string => draftKey(canonicalize(catalog, mode, scope));
    expect(key('multi', [FIZZ, SWAIN])).toBe('multi:50+105');
    expect(key('multi', [FIZZ, SWAIN, FIZZ])).toBe('multi:50+105');
    expect(key('multi', ['105', 50, 105])).toBe('multi:50+105');
    expect(key('multi', [FIZZ])).toBe('single:105');
    expect(key('single', [FIZZ, FIZZ])).toBe('single:105');
    expect(key('lines', ['star-guardian', 'project'])).toBe(key('lines', ['project', 'star-guardian']));
    expect(key('rarity', ['ultimate', 'mythic', 'ultimate'])).toBe('rarity:mythic+ultimate');
  });

  it('lines is a deduplicated union without bases (Elderwood + Coven = 17 + 27 − 1)', () => {
    const elder = eligibleKeys(catalog, 'lines', ['elderwood']);
    const coven = eligibleKeys(catalog, 'lines', ['coven']);
    const both = eligibleKeys(catalog, 'lines', ['elderwood', 'coven']);
    expect([elder.length, coven.length, both.length]).toEqual([17, 27, 43]);
    expect(both).toContain(56007);
    expect(new Set(both).size).toBe(both.length);
  });

  it('rarity never includes a base and the 8 rarities partition non-base skins', () => {
    const all = RARITY_IDS.flatMap((r) => eligibleKeys(catalog, 'rarity', [r]));
    expect(all.every((k) => index.skins.get(k)?.isBase === false)).toBe(true);
    expect(new Set(all).size).toBe(all.length);
    expect(all).toHaveLength(fixture.totals.nonBase);
    expect(eligibleKeys(catalog, 'rarity', [...RARITY_IDS])).toHaveLength(fixture.totals.nonBase);
  });

  it('one base per champion, disjoint key spaces, unique skin ids', () => {
    for (const c of catalog.champions) expect(index.skinsOf.get(c.id)?.filter((s) => s.isBase)).toHaveLength(1);
    expect(catalog.champions.every((c) => c.id > 0 && c.id < 1000)).toBe(true);
    expect(catalog.skins.every((s) => s.id >= 1000)).toBe(true);
    expect(index.skins.size).toBe(catalog.skins.length);
    expect(catalog.skins.every((s) => !s.isBase || s.familyIds.length === 0)).toBe(true);
  });

  it('full = every entry, best = one card per champion, sorted ascending', () => {
    const full = eligibleKeys(catalog, 'full');
    const best = eligibleKeys(catalog, 'best');
    // 2 145 depuis la révision de D3 (29/11) : les 5 paliers sont des entrées.
    expect(full).toHaveLength(2145);
    expect(best).toHaveLength(173);
    for (const keys of [full, best]) expect([...keys]).toEqual([...keys].sort((a, b) => a - b));
  });

  it('D10: an unlisted family is still a valid scope', () => {
    const hidden = catalog.families.find((f) => !f.listed);
    expect(hidden).toBeDefined();
    expect(eligibleKeys(catalog, 'lines', [hidden?.id ?? ''])).toHaveLength(hidden?.skinCount ?? -1);
  });
});

describe('tryCanonicalize reports instead of throwing (T11 loading)', () => {
  it.each([
    ['full', ['x'], { code: 'scope-not-allowed', mode: 'full' }],
    ['best', [1], { code: 'scope-not-allowed', mode: 'best' }],
    ['single', [], { code: 'empty', mode: 'single' }],
    ['multi', [], { code: 'empty', mode: 'multi' }],
    ['lines', [], { code: 'empty', mode: 'lines' }],
    ['rarity', [], { code: 'empty', mode: 'rarity' }],
    ['single', [SWAIN, FIZZ], { code: 'single-arity', count: 2 }],
    ['single', [0], { code: 'unknown-ids', mode: 'single', unknown: [0] }],
    ['multi', [SWAIN, 999, '1e2', '050', 1.5, 999], { code: 'unknown-ids', mode: 'multi', unknown: [999, '1e2', '050', 1.5] }],
    ['lines', ['project', 'nope', 7], { code: 'unknown-ids', mode: 'lines', unknown: ['nope', 7] }],
    ['rarity', ['base', 'mythic'], { code: 'unknown-ids', mode: 'rarity', unknown: ['base'] }],
    ['chroma', [], { code: 'unknown-mode', mode: 'chroma' }],
  ] as const)('%s %j', (mode, scope, issue) => {
    expect(tryCanonicalize(catalog, mode, scope)).toEqual({ ok: false, issue });
    expect(() => canonicalize(catalog, mode, scope)).toThrow(ScopeError);
  });

  it('error messages name the problem', () => {
    const message = (mode: string, scope: (number | string)[]): string => {
      try {
        canonicalize(catalog, mode, scope);
        return '';
      } catch (e) {
        return (e as Error).message;
      }
    };
    expect(message('lines', [])).toBe('lines needs at least one family');
    expect(message('rarity', [])).toBe('rarity needs at least one rarity');
    expect(message('single', [])).toBe('single needs at least one champion');
    expect(message('multi', [1, 'x'])).toBe('multi: unknown x');
    expect(message('full', [1])).toBe('full takes no scope');
    expect(message('single', [1, 2])).toBe('single needs exactly one champion, got 2');
    expect(message('zzz', [])).toBe('unknown mode "zzz"');
  });

  it('accepts canonical numeric strings from the URL boundary', () => {
    expect(canonicalize(catalog, 'single', ['105'])).toEqual({ mode: 'single', scope: [105] });
  });
});

describe('draftKey and parseDraftKey', () => {
  it.each([
    { mode: 'multi', scope: [105, 50] },
    { mode: 'multi', scope: [50] },
    { mode: 'multi', scope: [50, 50] },
    { mode: 'single', scope: [] },
    { mode: 'full', scope: [1] },
    { mode: 'lines', scope: ['star-guardian', 'project'] },
    { mode: 'rarity', scope: [] },
    { mode: 'lines', scope: ['Star Guardian'] },
  ])('rejects non-canonical %j', (sel) => {
    expect(() => draftKey(sel as unknown as Selection)).toThrow(TypeError);
  });

  it('round-trips every fixture key', () => {
    for (const e of fixture.examples) {
      const parsed = parseDraftKey(e.key);
      expect(parsed).not.toBeNull();
      const sel = canonicalize(catalog, parsed?.mode ?? '', parsed?.scope);
      expect(draftKey(sel)).toBe(e.key);
    }
  });

  it('parses the scope with the right types', () => {
    expect(parseDraftKey('multi:50+105')).toEqual({ mode: 'multi', scope: [50, 105] });
    expect(parseDraftKey('lines:project+star-guardian')).toEqual({ mode: 'lines', scope: ['project', 'star-guardian'] });
    expect(parseDraftKey('full:all')).toEqual({ mode: 'full', scope: [] });
  });

  it.each(['', 'full:', 'single:05', 'multi:105', 'best:any', 'lines:Star-Guardian', 'nope:all'])('rejects %j', (key) => {
    expect(parseDraftKey(key)).toBeNull();
  });
});

describe('memoization, stats and titles', () => {
  it('returns the same frozen array for the same selection', () => {
    const a = eligibleFor(catalog, canonicalize(catalog, 'multi', [FIZZ, SWAIN]));
    expect(eligibleKeys(catalog, 'multi', [SWAIN, FIZZ])).toBe(a);
    expect(Object.isFrozen(a)).toBe(true);
  });

  it('evicts the oldest entry past 64 selections and recomputes the same keys', () => {
    const first = eligibleKeys(catalog, 'single', [1]);
    for (const c of catalog.champions.slice(1, 70)) eligibleKeys(catalog, 'single', [c.id]);
    const again = eligibleKeys(catalog, 'single', [1]);
    expect(again).not.toBe(first);
    expect(again).toEqual(first);
  });

  it('counts "N skins · M champions" (Mythic = 173 · 99)', () => {
    expect(scopeStats(catalog, canonicalize(catalog, 'rarity', ['mythic']))).toEqual({ cards: 173, champions: 99, bases: 0 });
  });

  it('skips keys missing from the catalogue in stats', () => {
    const other = { ...catalog, skins: catalog.skins.filter((s) => s.id !== 50000) };
    expect(scopeStats(other, { mode: 'single', scope: [SWAIN] })).toEqual({ cards: 10, champions: 1, bases: 0 });
  });

  it.each([
    ['full', [], 'My Full Collection'],
    ['best', [], 'My Best Skin per Champion'],
    ['single', [NOCTURNE], 'Nocturne skins'],
    ['multi', [FIZZ, SWAIN], 'Fizz + Swain'],
    ['lines', ['star-guardian', 'project'], 'PROJECT + Star Guardian'],
    ['rarity', ['mythic', 'ultimate'], 'Ultimate + Mythic skins'],
  ] as const)('default title of %s %j is %s', (mode, scope, title) => {
    expect(defaultTitle(catalog, canonicalize(catalog, mode, scope))).toBe(title);
  });

  it('falls back to the raw id for a title outside the catalogue', () => {
    expect(defaultTitle(catalog, { mode: 'single', scope: [998] })).toBe('998 skins');
    expect(defaultTitle(catalog, { mode: 'lines', scope: ['gone'] })).toBe('gone');
  });
});
