import { describe, expect, it } from 'vitest';
import { catalog, FIZZ, SWAIN } from '../domain/__fixtures__/catalog.ts';
import { draftKey, scopeStats } from '../domain/index.ts';
import {
  familiesOfDrafts,
  filterRows,
  initialPick,
  isSelectorMode,
  previewOf,
  resolvePick,
  selectorRows,
  statsLabel,
  toggle,
} from './selectorModel.ts';

const ids = (rows: readonly { id: string | number }[]) => rows.map((r) => r.id);

describe('selectorRows', () => {
  it('Skin Lines lists the 107 listed families, widest first, with "M champions · N skins" (mockup)', () => {
    const rows = selectorRows(catalog, 'lines');
    expect(rows).toHaveLength(catalog.families.filter((f) => f.listed).length);
    expect(rows).toHaveLength(107);
    expect(rows.find((r) => r.id === 'star-guardian')?.meta).toBe('27 champions · 39 skins');
    const champs = rows.map((r) => catalog.families.find((f) => f.id === r.id)?.championCount ?? 0);
    expect(champs).toEqual([...champs].sort((a, b) => b - a));
    expect(rows.some((r) => r.belowThreshold)).toBe(false);
    expect(selectorRows(catalog, 'lines')).toBe(rows);
  });

  it('adds families of existing drafts even below the threshold (D10), marked as such', () => {
    const hidden = catalog.families.find((f) => !f.listed);
    if (!hidden) throw new Error('fixture has no hidden family');
    const rows = selectorRows(catalog, 'lines', familiesOfDrafts([`lines:${hidden.id}`, 'multi:50+105', 'nonsense']));
    expect(rows).toHaveLength(108);
    expect(rows.find((r) => r.id === hidden.id)).toMatchObject({ belowThreshold: true });
  });

  it('champions: 173 by name with their skin count and base', () => {
    const rows = selectorRows(catalog, 'multi');
    expect(rows).toHaveLength(173);
    expect(rows[0]?.label).toBe('Aatrox');
    expect(rows.find((r) => r.id === FIZZ)).toMatchObject({ label: 'Fizz', meta: '14 skins', base: { id: 105000 } });
  });

  it('rarities: Transcendent to Standard with their counters', () => {
    const rows = selectorRows(catalog, 'rarity');
    expect(ids(rows)).toEqual(['transcendent', 'exalted', 'ultimate', 'mythic', 'legendary', 'epic', 'rare', 'standard']);
    expect(rows.find((r) => r.id === 'mythic')?.meta).toBe('173 skins · 99 champions');
    // Risen Legend et Immortalized Legend d'Ahri, Kai'Sa et Tristana (D3 révisée le 29/11).
    expect(rows[0]?.meta).toBe('6 skins · 3 champions');
  });
});

describe('filterRows', () => {
  it('"KDA" finds K/DA; accents, case and punctuation are ignored', () => {
    const lines = selectorRows(catalog, 'lines');
    expect(ids(filterRows(lines, 'KDA'))).toContain('kda');
    expect(ids(filterRows(lines, 'la ilusion')).length).toBeGreaterThan(0);
    expect(filterRows(lines, '  ')).toBe(lines);
    expect(filterRows(lines, 'zzzz')).toEqual([]);
    const champs = selectorRows(catalog, 'single');
    expect(filterRows(champs, 'kaisa').map((r) => r.label)).toEqual(["Kai'Sa"]);
    expect(filterRows(champs, 'monkeyking').map((r) => r.label)).toEqual(['Wukong']);
  });
});

describe('toggle and resolvePick', () => {
  it('single replaces, the others add and remove', () => {
    expect(toggle('single', [SWAIN], FIZZ)).toEqual([FIZZ]);
    expect(toggle('multi', [SWAIN], FIZZ)).toEqual([SWAIN, FIZZ]);
    expect(toggle('multi', [SWAIN, FIZZ], SWAIN)).toEqual([FIZZ]);
  });

  it('Star Guardian + PROJECT: one list of 72 without duplicates', () => {
    const r = resolvePick(catalog, 'lines', ['star-guardian', 'project']);
    if (!r.ok) throw new Error('invalid');
    expect(draftKey(r.selection)).toBe('lines:project+star-guardian');
    expect(statsLabel(scopeStats(catalog, r.selection).cards, scopeStats(catalog, r.selection).champions)).toBe('72 skins · 50 champions');
  });

  it('one champion in Selected Champions opens Single (D2); empty is invalid', () => {
    const r = resolvePick(catalog, 'multi', [FIZZ]);
    expect(r.ok && draftKey(r.selection)).toBe('single:105');
    expect(resolvePick(catalog, 'rarity', [])).toMatchObject({ ok: false, issue: { code: 'empty' } });
  });

  it('formats singular counts', () => {
    expect(statsLabel(1, 1)).toBe('1 skin · 1 champion');
    expect(statsLabel(1006, 2)).toBe('1006 skins · 2 champions');
  });
});

describe('initialPick', () => {
  it('reads ?scope= in any case, skipping unknown ids', () => {
    expect(initialPick(catalog, 'multi', 'Fizz+swain+Nobody+Fizz')).toEqual([FIZZ, SWAIN]);
    expect(initialPick(catalog, 'single', 'Fizz+Swain')).toEqual([FIZZ]);
    expect(initialPick(catalog, 'lines', 'Project+ghost')).toEqual(['project']);
    expect(initialPick(catalog, 'rarity', undefined)).toEqual([]);
  });

  it('isSelectorMode', () => {
    expect(isSelectorMode('lines')).toBe(true);
    expect(isSelectorMode('full')).toBe(false);
  });
});

describe('previewOf', () => {
  it('first 16 cards by champion, then skin number (base first)', () => {
    const r = resolvePick(catalog, 'single', [FIZZ]);
    if (!r.ok) throw new Error('invalid');
    const p = previewOf(catalog, r.selection, 16);
    expect(p).toHaveLength(14);
    expect(p[0]?.skin.isBase).toBe(true);
    expect(p.map((c) => c.skin.num)).toEqual([...p.map((c) => c.skin.num)].sort((a, b) => a - b));
    const full = resolvePick(catalog, 'rarity', ['epic']);
    if (!full.ok) throw new Error('invalid');
    expect(previewOf(catalog, full.selection)).toHaveLength(16);
  });
});
