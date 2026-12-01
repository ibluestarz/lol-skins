import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DRAFT_KEY_RE } from './scope.ts';

// Garde-fou du contrat T01 (portage T07, identique à la référence : scope.test.ts) : chaque clé de brouillon de la fixture respecte la grammaire
// de docs/regles.md, et la grammaire rejette les formes non canoniques. Hors ligne, sans réseau.

interface Fixture {
  examples: { mode: string; key: string }[];
}

const fixture = JSON.parse(readFileSync(new URL('../../reports/rules-examples.json', import.meta.url), 'utf8')) as Fixture;

describe('draft key grammar (T01 contract)', () => {
  it('covers the six skin modes', () => {
    const modes = new Set(fixture.examples.map((e) => e.mode));
    expect([...modes].sort()).toEqual(['best', 'full', 'lines', 'multi', 'rarity', 'single']);
  });

  it.each(fixture.examples.map((e) => [e.key]))('accepts fixture key %s', (key) => {
    expect(DRAFT_KEY_RE.test(key)).toBe(true);
  });

  it.each(['full:', 'best:any', 'single:0', 'single:05', 'multi:105', 'lines:Star-Guardian', 'rarity:', 'rarity:mythic+', 'lines:project+-x'])(
    'rejects non-canonical key %s',
    (key) => {
      expect(DRAFT_KEY_RE.test(key)).toBe(false);
    },
  );
});
