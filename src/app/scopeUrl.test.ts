import { describe, expect, it } from 'vitest';
import { catalog, FIZZ, SWAIN } from '../domain/__fixtures__/catalog.ts';
import { canonicalize, draftKey } from '../domain/index.ts';
import { decodeScope, editPath, readScopeParam, scopeSegment, selectPath } from './scopeUrl.ts';

const ok = (mode: Parameters<typeof decodeScope>[1], segment: string | undefined) => {
  const r = decodeScope(catalog, mode, segment);
  if (!r.ok) throw new Error(JSON.stringify(r.issue));
  return { key: draftKey(r.selection), path: r.path };
};

describe('scopeSegment / editPath / selectPath', () => {
  it('Swain + Fizz → /edit/multi/Fizz+Swain (aliases by code point), key multi:50+105', () => {
    const sel = canonicalize(catalog, 'multi', [SWAIN, FIZZ]);
    expect(scopeSegment(catalog, sel)).toBe('Fizz+Swain');
    expect(editPath(catalog, sel)).toBe('/edit/multi/Fizz+Swain');
    expect(draftKey(sel)).toBe('multi:50+105');
    expect(selectPath('multi', catalog, sel)).toBe('/select/multi?scope=Fizz+Swain');
  });

  it('full and best have no segment', () => {
    const sel = canonicalize(catalog, 'full');
    expect(scopeSegment(catalog, sel)).toBeUndefined();
    expect(editPath(catalog, sel)).toBe('/edit/full');
    expect(selectPath('lines')).toBe('/select/lines');
    expect(selectPath('lines', catalog, sel)).toBe('/select/lines');
  });

  it('families and rarities keep their canonical ids', () => {
    expect(editPath(catalog, canonicalize(catalog, 'lines', ['star-guardian', 'project']))).toBe('/edit/lines/project+star-guardian');
    expect(editPath(catalog, canonicalize(catalog, 'rarity', ['ultimate', 'mythic']))).toBe('/edit/rarity/mythic+ultimate');
  });

  it('falls back to the numeric id for a champion missing from the catalogue', () => {
    const other = { ...catalog, champions: catalog.champions.filter((c) => c.id !== FIZZ) };
    expect(scopeSegment(other, { mode: 'multi', scope: [SWAIN, FIZZ] })).toBe('105+Swain');
  });
});

describe('decodeScope', () => {
  it.each([
    ['Fizz+Swain'],
    ['Swain+Fizz'],
    ['swain+FIZZ'],
    ['50+105'],
    ['Swain+105+fizz+Fizz'],
    ['Fizz%2BSwain'],
  ])('multi %s → multi:50+105 at /edit/multi/Fizz+Swain', (segment) => {
    expect(ok('multi', segment)).toEqual({ key: 'multi:50+105', path: '/edit/multi/Fizz+Swain' });
  });

  it('multi with one champion becomes single (D2)', () => {
    expect(ok('multi', 'Swain')).toEqual({ key: 'single:50', path: '/edit/single/Swain' });
    expect(ok('multi', 'Swain+swain')).toEqual({ key: 'single:50', path: '/edit/single/Swain' });
  });

  it('accepts display names (Wukong, Nunu & Willump) and redirects to the alias', () => {
    expect(ok('single', 'wukong')).toEqual({ key: 'single:62', path: '/edit/single/MonkeyKing' });
    expect(ok('single', 'Nunu%20%26%20Willump')).toEqual({ key: 'single:20', path: '/edit/single/Nunu' });
  });

  it('lowercases families and rarities, sorts and dedupes them', () => {
    expect(ok('lines', 'Star-Guardian+project+project')).toEqual({ key: 'lines:project+star-guardian', path: '/edit/lines/project+star-guardian' });
    expect(ok('rarity', 'Mythic')).toEqual({ key: 'rarity:mythic', path: '/edit/rarity/mythic' });
  });

  it('full and best decode without a segment', () => {
    expect(ok('full', undefined)).toEqual({ key: 'full:all', path: '/edit/full' });
  });

  it('reports unknown ids, empty scopes and malformed segments without throwing', () => {
    expect(decodeScope(catalog, 'multi', 'Swain+Nobody')).toEqual({ ok: false, issue: { code: 'unknown-ids', mode: 'multi', unknown: ['Nobody'] } });
    expect(decodeScope(catalog, 'lines', 'ghost-line')).toMatchObject({ ok: false, issue: { code: 'unknown-ids' } });
    expect(decodeScope(catalog, 'rarity', '++')).toMatchObject({ ok: false, issue: { code: 'empty' } });
    expect(decodeScope(catalog, 'single', 'Swain+Fizz')).toMatchObject({ ok: false, issue: { code: 'single-arity', count: 2 } });
    expect(decodeScope(catalog, 'lines', '%E0%A4%A')).toEqual({ ok: false, issue: { code: 'malformed' } });
    expect(decodeScope(catalog, 'single', undefined)).toMatchObject({ ok: false, issue: { code: 'empty' } });
  });
});

describe('readScopeParam', () => {
  it('reads + literally (URLSearchParams turns it into a space)', () => {
    expect(readScopeParam('?scope=Fizz+Swain')).toBe('Fizz+Swain');
    expect(readScopeParam('?scope=Fizz%2BSwain')).toBe('Fizz+Swain');
    expect(readScopeParam('?scope=')).toBeUndefined();
    expect(readScopeParam('')).toBeUndefined();
  });
});
