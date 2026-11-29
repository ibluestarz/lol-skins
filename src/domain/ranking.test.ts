import { describe, expect, it } from 'vitest';
import { catalog, FIZZ, SWAIN } from './__fixtures__/catalog.ts';
import { type CardKey, DEFAULT_TIERS, type Draft, DRAFT_SCHEMA_VERSION, TIER_COLORS, TIER_INK } from './model.ts';
import {
  chosenSkinCount,
  resetChoices,
  addTier,
  carryOver,
  chooseSkin,
  dedupe,
  deleteTier,
  locate,
  moveTier,
  newDraft,
  place,
  rankedKeys,
  recolorTier,
  renameTier,
  reset,
  retitle,
  TITLE_MAX,
  restoreTier,
  TIER_LABEL_MAX,
  unrank,
} from './ranking.ts';
import { eligibleKeys, draftKey } from './scope.ts';
import { pool } from './search.ts';

const items = (d: Draft): Record<string, readonly CardKey[]> => Object.fromEntries(d.tiers.map((t) => [t.label, t.items]));
const multi = (): Draft => newDraft(catalog, 'multi', [FIZZ, SWAIN]);
/** Brouillon Swain + Fizz avec S = [a, b, c, d]. */
const withS = (keys: CardKey[] = [50001, 50002, 50003, 50004]): Draft => keys.reduce((d, k) => place(d, k, 't1'), multi());

describe('newDraft and reset', () => {
  it('starts with five empty default tiers and everything unranked', () => {
    const d = multi();
    expect(d).toMatchObject({ schemaVersion: DRAFT_SCHEMA_VERSION, catalogVersion: '16.23.1', mode: 'multi', scope: [50, 105], title: 'Fizz + Swain', choice: {} });
    expect(d.tiers.map((t) => [t.id, t.label, t.color, t.items.length])).toEqual(DEFAULT_TIERS.map((t) => [t.id, t.label, t.color, 0]));
    expect(pool(d, catalog).unranked).toBe(25);
  });

  it('canonicalizes the scope and accepts a title and custom tiers', () => {
    const d = newDraft(catalog, 'multi', [FIZZ], { title: 'Mine', tiers: [{ id: 'x', label: 'Top', color: '#000000', items: [1] }] });
    expect(draftKey(d)).toBe('single:105');
    expect(d.title).toBe('Mine');
    expect(d.tiers).toEqual([{ id: 'x', label: 'Top', color: '#000000', items: [] }]);
  });

  it('reset returns every card to Unranked and keeps the tiers, the title and the skin choices (prototype doReset)', () => {
    let d = newDraft(catalog, 'best');
    d = retitle(renameTier(chooseSkin(place(addTier(d), SWAIN, 't6'), catalog, SWAIN, 50012), 't1', 'Top'), 'Mine');
    const r = reset(d);
    expect(r.tiers.map((t) => [t.id, t.label, t.color, t.items.length])).toEqual(d.tiers.map((t) => [t.id, t.label, t.color, 0]));
    expect(r.choice).toEqual({ [SWAIN]: 50012 });
    expect([r.mode, r.title]).toEqual(['best', 'Mine']);
    expect(reset(r)).toBe(r);
  });

  it('retitle truncates to 80 characters and keeps the same object when nothing changes', () => {
    const d = multi();
    expect(retitle(d, d.title)).toBe(d);
    expect(retitle(d, 'x'.repeat(100)).title).toHaveLength(TITLE_MAX);
    expect(retitle(d, '').title).toBe('');
  });
});

describe('place', () => {
  it('same tier, later position: the final index accounts for the removal', () => {
    // [a, b, c, d] : a vers l'index final 2 → [b, c, a, d], et non [b, a, c, d].
    const d = place(withS(), 50001, 't1', 2);
    expect(items(d).S).toEqual([50002, 50003, 50001, 50004]);
    expect(locate(d, 50001)).toEqual({ tierId: 't1', index: 2 });
  });

  it('same tier, earlier position', () => {
    expect(items(place(withS(), 50004, 't1', 1)).S).toEqual([50001, 50004, 50002, 50003]);
  });

  it('to the last position, and past the end clamps to the last', () => {
    expect(items(place(withS(), 50001, 't1', 3)).S).toEqual([50002, 50003, 50004, 50001]);
    expect(items(place(withS(), 50001, 't1', 99)).S).toEqual([50002, 50003, 50004, 50001]);
    expect(items(place(withS(), 50004, 't1', -5)).S).toEqual([50004, 50001, 50002, 50003]);
  });

  it('across tiers removes the card from its old tier', () => {
    const d = place(withS(), 50002, 't2', 0);
    expect(items(d)).toMatchObject({ S: [50001, 50003, 50004], A: [50002] });
  });

  it('from the pool, at the end by default', () => {
    const d = place(place(multi(), 105000, 't4'), 105001, 't4');
    expect(items(d).C).toEqual([105000, 105001]);
  });

  it('returns the same draft when nothing moves', () => {
    const d = withS();
    expect(place(d, 50003, 't1', 2)).toBe(d);
    expect(place(d, 50004, 't1')).toBe(d);
  });

  it('keeps untouched tiers by reference and never mutates its input', () => {
    const before = withS();
    const snapshot = structuredClone(before);
    const after = place(before, 50001, 't2', 0);
    expect(after.tiers[2]).toBe(before.tiers[2]);
    expect(after.tiers[0]).not.toBe(before.tiers[0]);
    expect(before).toEqual(snapshot);
  });

  it('rejects an unknown tier, a non-integer index and a key of the wrong kind', () => {
    expect(() => place(multi(), 50001, 'nope')).toThrow(RangeError);
    expect(() => place(multi(), 50001, 't1', 1.5)).toThrow(RangeError);
    expect(() => place(multi(), 50001, 't1', Number.NaN)).toThrow(RangeError);
    expect(() => place(multi(), SWAIN, 't1')).toThrow(TypeError);
    expect(() => place(newDraft(catalog, 'best'), 50001, 't1')).toThrow(TypeError);
    expect(() => place(newDraft(catalog, 'best'), 0, 't1')).toThrow(TypeError);
  });
});

describe('unrank and locate', () => {
  it('sends the card back to the pool', () => {
    const d = unrank(withS(), 50002);
    expect(items(d).S).toEqual([50001, 50003, 50004]);
    expect(locate(d, 50002)).toBeNull();
    expect(pool(d, catalog).groups[0]?.items.map((c) => c.key)).toContain(50002);
  });

  it('is a no-op for an unranked card', () => {
    const d = withS();
    expect(unrank(d, 105000)).toBe(d);
  });
});

describe('resetChoices (best, 29/11)', () => {
  it('every champion goes back to the base skin; tiers, positions and title are unchanged', () => {
    let d = place(place(newDraft(catalog, 'best'), SWAIN, 't1'), FIZZ, 't2');
    d = chooseSkin(chooseSkin(d, catalog, SWAIN, 50012), catalog, FIZZ, 105025);
    expect(chosenSkinCount(d)).toBe(2);
    const r = resetChoices(d);
    expect(r.choice).toEqual({});
    expect(chosenSkinCount(r)).toBe(0);
    expect(r.tiers).toBe(d.tiers);
    expect(r.title).toBe(d.title);
  });

  it('nothing chosen, or another mode: the same draft', () => {
    const best = newDraft(catalog, 'best');
    expect(resetChoices(best)).toBe(best);
    const full = newDraft(catalog, 'full');
    expect(resetChoices(full)).toBe(full);
    expect(chosenSkinCount(full)).toBe(0);
  });
});

describe('chooseSkin (best)', () => {
  it('Swain in S position 1 keeps his place and stays a single card after choosing Crystal Rose', () => {
    let d = place(place(newDraft(catalog, 'best'), SWAIN, 't1'), FIZZ, 't1');
    d = chooseSkin(d, catalog, SWAIN, 50012);
    expect(d.choice).toEqual({ [SWAIN]: 50012 });
    expect(locate(d, SWAIN)).toEqual({ tierId: 't1', index: 0 });
    expect(rankedKeys(d).filter((k) => k === SWAIN)).toHaveLength(1);
  });

  it('choosing the base removes the entry; repeating a choice is a no-op', () => {
    const d = chooseSkin(newDraft(catalog, 'best'), catalog, SWAIN, 50012);
    expect(chooseSkin(d, catalog, SWAIN, 50012)).toBe(d);
    const back = chooseSkin(d, catalog, SWAIN, 50000);
    expect(back.choice).toEqual({});
    expect(chooseSkin(back, catalog, SWAIN, 50000)).toBe(back);
  });

  it('keeps other champions’ choices when one goes back to base', () => {
    const d = chooseSkin(chooseSkin(newDraft(catalog, 'best'), catalog, SWAIN, 50012), catalog, FIZZ, 105015);
    expect(chooseSkin(d, catalog, SWAIN, 50000).choice).toEqual({ [FIZZ]: 105015 });
  });

  it('rejects a skin of another champion, an unknown skin and a skin-keyed draft', () => {
    const best = newDraft(catalog, 'best');
    expect(() => chooseSkin(best, catalog, SWAIN, 105015)).toThrow(RangeError);
    expect(() => chooseSkin(best, catalog, SWAIN, 50999)).toThrow(RangeError);
    expect(() => chooseSkin(multi(), catalog, SWAIN, 50012)).toThrow(TypeError);
  });
});

describe('tier editing', () => {
  it('adds a tier with the next free letter and a palette colour, at the end or at an index', () => {
    const d = addTier(multi());
    expect(d.tiers.at(-1)).toEqual({ id: 't6', label: 'E', color: '#E6A3C8', items: [] });
    const first = addTier(multi(), { label: '  Top   tier ', color: '#0ac8b9', index: 0 });
    expect(first.tiers[0]).toEqual({ id: 't6', label: 'Top tier', color: '#0AC8B9', items: [] });
    expect(addTier(multi(), { index: -3 }).tiers[0]?.id).toBe('t6');
  });

  it('never reuses a tier id, even after deletions', () => {
    let d = addTier(deleteTier(multi(), 't2').draft);
    expect(d.tiers.map((t) => t.id)).toEqual(['t1', 't3', 't4', 't5', 't6']);
    d = addTier(d);
    expect(new Set(d.tiers.map((t) => t.id)).size).toBe(d.tiers.length);
  });

  it('falls back to "Tier N" once every letter is used', () => {
    let d = newDraft(catalog, 'full', [], { tiers: [] });
    for (let i = 0; i < 26; i++) d = addTier(d);
    expect(d.tiers.at(-1)?.label).toBe('Z');
    expect(addTier(d).tiers.at(-1)?.label).toBe('Tier 27');
  });

  it('renames with trimming and a length cap; rejects an empty label', () => {
    const d = renameTier(multi(), 't1', '  God   tier ');
    expect(d.tiers[0]?.label).toBe('God tier');
    expect(renameTier(d, 't1', 'God tier')).toBe(d);
    // Plafond en graphèmes : un emoji composé (famille, 11 unités UTF-16) n'est jamais coupé.
    const family = '👨‍👩‍👧‍👦';
    expect(renameTier(d, 't1', family.repeat(40)).tiers[0]?.label).toBe(family.repeat(TIER_LABEL_MAX));
    expect(() => renameTier(d, 't1', '   ')).toThrow(RangeError);
    expect(() => renameTier(d, 'nope', 'X')).toThrow(RangeError);
  });

  it('recolours with a normalized hex; rejects anything else', () => {
    const d = recolorTier(multi(), 't2', '#86c8da');
    expect(d.tiers[1]?.color).toBe('#86C8DA');
    expect(recolorTier(d, 't2', '#86C8DA')).toBe(d);
    expect(() => recolorTier(d, 't2', 'red')).toThrow(RangeError);
    expect(() => addTier(d, { color: '#FFF' })).toThrow(RangeError);
  });

  it('moves a tier up and down, clamped', () => {
    const d = moveTier(multi(), 't1', 1);
    expect(d.tiers.map((t) => t.label)).toEqual(['A', 'S', 'B', 'C', 'D']);
    expect(moveTier(d, 't1', 99).tiers.map((t) => t.label)).toEqual(['A', 'B', 'C', 'D', 'S']);
    expect(moveTier(d, 't1', 1)).toBe(d);
    expect(() => moveTier(d, 't1', 0.5)).toThrow(RangeError);
  });

  it('deleting S with 3 cards frees them in order; they return to the pool', () => {
    const before = withS([50001, 50002, 50003]);
    const { draft, freed } = deleteTier(before, 't1');
    expect(freed).toEqual([50001, 50002, 50003]);
    expect(draft.tiers.map((t) => t.label)).toEqual(['A', 'B', 'C', 'D']);
    expect(pool(draft, catalog).unranked).toBe(25);
    expect(pool(before, catalog).unranked).toBe(22);
    expect(() => deleteTier(before, 'nope')).toThrow(RangeError);
  });
});

describe('dedupe (corrupted data)', () => {
  it('removes a duplicate key, keeping the first occurrence, and reports it', () => {
    const good = withS([50001, 50002]);
    const corrupted: Draft = { ...good, tiers: good.tiers.map((t) => (t.id === 't3' ? { ...t, items: [50002, 105000, 50001] } : t)) };
    const { draft, duplicates, renamedTiers } = dedupe(corrupted);
    expect(duplicates).toEqual([50002, 50001]);
    expect(renamedTiers).toEqual([]);
    expect(items(draft)).toMatchObject({ S: [50001, 50002], B: [105000] });
    expect(draft.tiers[0]).toBe(corrupted.tiers[0]);
  });

  it('renames duplicate tier ids', () => {
    const good = multi();
    const corrupted: Draft = { ...good, tiers: [...good.tiers, { id: 't1', label: 'Z', color: '#000000', items: [] }] };
    const { draft, renamedTiers } = dedupe(corrupted);
    expect(renamedTiers).toEqual([{ from: 't1', to: 't6' }]);
    expect(new Set(draft.tiers.map((t) => t.id)).size).toBe(6);
  });

  it('returns the same draft when it is sound', () => {
    const d = withS();
    expect(dedupe(d)).toEqual({ draft: d, duplicates: [], renamedTiers: [] });
    expect(dedupe(d).draft).toBe(d);
  });
});

describe('carryOver (neighbour selection)', () => {
  const ranked = (): Draft => {
    let d = withS([50001, 105004, 50003]);
    d = place(d, 105000, 't2');
    return renameTier(d, 't5', 'Trash');
  };

  it('removing Fizz from Swain + Fizz keeps the Swain cards in place and the tier structure', () => {
    const d = carryOver(ranked(), catalog, 'multi', [SWAIN]);
    expect(draftKey(d)).toBe('single:50');
    expect(d.title).toBe('Swain skins');
    expect(items(d)).toEqual({ S: [50001, 50003], A: [], B: [], C: [], Trash: [] });
    expect(d.tiers.map((t) => t.id)).toEqual(ranked().tiers.map((t) => t.id));
  });

  it('carries between skin-keyed modes (multi → full keeps every ranked card)', () => {
    expect(rankedKeys(carryOver(ranked(), catalog, 'full'))).toEqual(rankedKeys(ranked()));
  });

  it('never carries ranks to or from best', () => {
    const toBest = carryOver(ranked(), catalog, 'best');
    expect(rankedKeys(toBest)).toEqual([]);
    expect(toBest.tiers.map((t) => t.label)).toEqual(['S', 'A', 'B', 'C', 'Trash']);
    const best = chooseSkin(place(newDraft(catalog, 'best'), SWAIN, 't1'), catalog, SWAIN, 50012);
    const fromBest = carryOver(best, catalog, 'single', [SWAIN]);
    expect(rankedKeys(fromBest)).toEqual([]);
    expect(fromBest.choice).toEqual({});
  });

  it('returns the same draft for the same canonical selection', () => {
    const d = ranked();
    expect(carryOver(d, catalog, 'multi', [FIZZ, SWAIN, FIZZ])).toBe(d);
  });

  it('rejects an invalid target scope', () => {
    expect(() => carryOver(ranked(), catalog, 'single', [])).toThrow();
  });
});

describe('tier palette (T08)', () => {
  // Contraste WCAG 2.x entre deux couleurs #RRGGBB.
  const luminance = (hex: string): number => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string): number => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
    return (hi + 0.05) / (lo + 0.05);
  };

  it('offers 8 distinct #RRGGBB colours, the 5 defaults first', () => {
    expect(TIER_COLORS).toHaveLength(8);
    expect(new Set(TIER_COLORS).size).toBe(8);
    expect(TIER_COLORS.slice(0, 5)).toEqual(DEFAULT_TIERS.map((t) => t.color));
    for (const c of TIER_COLORS) expect(c).toMatch(/^#[0-9A-F]{6}$/);
  });

  it('keeps the ink letter at 4.5:1 or more on every colour', () => {
    for (const c of TIER_COLORS) expect(contrast(c, TIER_INK), c).toBeGreaterThanOrEqual(4.5);
  });

  it('new tiers cycle through all 8 colours', () => {
    let d = newDraft(catalog, 'full', [], { tiers: [] });
    for (let i = 0; i < 9; i++) d = addTier(d);
    expect(d.tiers.map((t) => t.color)).toEqual([...TIER_COLORS, TIER_COLORS[0]]);
  });
});

describe('restoreTier (Undo after a tier deletion, T08)', () => {
  const deleted = () => {
    const d = withS([50001, 50002, 50003]);
    const tier = d.tiers[0] as (typeof d.tiers)[number];
    return { before: d, tier, ...deleteTier(d, 't1') };
  };

  it('puts the tier back at its index with its id, label, colour and cards in order', () => {
    const { before, tier, draft, freed } = deleted();
    expect(freed).toEqual([50001, 50002, 50003]);
    const r = restoreTier(draft, tier, 0, freed);
    expect(r).toEqual(before);
    expect(pool(r, catalog).unranked).toBe(pool(before, catalog).unranked);
  });

  it('keeps the moves made after the deletion: a card ranked elsewhere stays there', () => {
    const { tier, draft, freed } = deleted();
    const moved = place(place(draft, 50002, 't3', 0), FIZZ * 1000 + 1, 't2');
    const r = restoreTier(moved, tier, 0, freed);
    expect(items(r)).toMatchObject({ S: [50001, 50003], A: [FIZZ * 1000 + 1], B: [50002] });
    expect(new Set(rankedKeys(r)).size).toBe(rankedKeys(r).length);
  });

  it('clamps the index and gives a fresh id if the old one was taken meanwhile', () => {
    const d = addTier(multi());
    const t6 = d.tiers.at(-1) as (typeof d.tiers)[number];
    const { draft, freed } = deleteTier(place(d, 50001, 't6'), 't6');
    const reused = addTier(draft);
    expect(reused.tiers.at(-1)?.id).toBe('t6');
    const r = restoreTier(reused, { ...t6, items: [50001] }, 99, freed);
    expect(r.tiers.map((t) => t.id)).toEqual(['t1', 't2', 't3', 't4', 't5', 't6', 't7']);
    expect(r.tiers.at(-1)).toMatchObject({ label: t6.label, color: t6.color, items: [50001] });
    expect(new Set(r.tiers.map((t) => t.id)).size).toBe(7);
  });

  it('rejects a bad index or a key of the wrong kind', () => {
    const { tier, draft, freed } = deleted();
    expect(() => restoreTier(draft, tier, 0.5, freed)).toThrow(RangeError);
    expect(() => restoreTier(draft, tier, 0, [SWAIN])).toThrow(TypeError);
  });
});

describe('invariants under random operation sequences (uniqueness, union, cardinality)', () => {
  // PRNG déterministe (mulberry32) : un échec se rejoue à l'identique.
  const rng = (seed: number) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  it.each([
    ['multi', [SWAIN, FIZZ]],
    ['best', []],
    ['lines', ['project', 'star-guardian']],
    ['full', []],
  ] as const)('%s %j: 400 random operations', (mode, scope) => {
    const random = rng(mode.length * 7919 + scope.length);
    const int = (n: number): number => Math.floor(random() * n);
    const eligible = eligibleKeys(catalog, mode, scope);
    const pick = <T,>(xs: readonly T[]): T => xs[int(xs.length)] as T;
    let d = newDraft(catalog, mode, scope);

    for (let step = 0; step < 400; step++) {
      const tiers = d.tiers;
      const op = int(10);
      if (op < 5 && tiers.length) d = place(d, pick(eligible), pick(tiers).id, int(8) - 1);
      else if (op === 5) d = unrank(d, pick(eligible));
      else if (op === 6 && tiers.length) d = moveTier(d, pick(tiers).id, int(tiers.length + 1));
      else if (op === 7 && tiers.length > 1) {
        const tier = pick(tiers);
        const at = tiers.indexOf(tier);
        const { draft, freed } = deleteTier(d, tier.id);
        // Undo une fois sur deux, après une opération intercalée : restoreTier ne doit jamais dupliquer.
        d = random() < 0.5 ? restoreTier(place(draft, pick(eligible), pick(draft.tiers).id), tier, at, freed) : draft;
      }
      else if (op === 8 && tiers.length < 8) d = addTier(d, { index: int(tiers.length + 1) });
      else if (op === 9) d = carryOver(d, catalog, mode, [...scope].reverse());

      const ranked = rankedKeys(d);
      const view = pool(d, catalog);
      const pooled = view.groups.flatMap((g) => g.items.map((c) => c.key));
      // Unicité : aucune clé deux fois dans les rangs, aucun id de rang en double.
      expect(new Set(ranked).size, `step ${step}`).toBe(ranked.length);
      expect(new Set(d.tiers.map((t) => t.id)).size).toBe(d.tiers.length);
      expect(dedupe(d).draft).toBe(d);
      // Union : rangs ∪ réserve = éligibles, sans intersection.
      expect(ranked.every((k) => eligible.includes(k))).toBe(true);
      expect(pooled.some((k) => ranked.includes(k))).toBe(false);
      expect([...ranked, ...pooled].sort((a, b) => a - b)).toEqual([...eligible]);
      // Cardinalité.
      expect(ranked.length + view.unranked).toBe(eligible.length);
      expect(view.matched).toBe(view.unranked);
    }
  });
});
