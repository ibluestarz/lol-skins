import { describe, expect, it } from 'vitest';
import { checkFamilyMap } from './families.ts';
import { addTargets, baseName, proposeFamilies, renderProposals, slugify } from './proposals.ts';
import { parseScenarios, scenarioTransform } from './scenarios.ts';
import { realFamilyMap } from './test-helpers.ts';

const lines = [
  { id: 19, name: 'Star Guardian' },
  { id: 20, name: 'Star Guardian 2' },
  { id: 40, name: 'Hextech' },
];
const opts = { today: '2026-12-10', cdragonPatch: '16.24' };

describe('baseName / slugify', () => {
  it('retire accents, casse, sous-titre, année, saison, chiffres romains et numéros', () => {
    expect(baseName('Star Guardian 2026')).toBe('star guardian');
    expect(baseName('Pentakill III: The Lost Chapter')).toBe('pentakill');
    expect(baseName('Star Guardian Season 5')).toBe('star guardian');
    expect(baseName('La Ilusión')).toBe('la ilusion');
    expect(baseName('Dark Star')).toBe('dark star');
  });
  it('donne un identifiant de famille valide', () => {
    expect(slugify('Faerie Court')).toBe('faerie-court');
    expect(slugify('Cats & Dogs')).toBe('cats-and-dogs');
    expect(slugify('La Ilusión')).toBe('la-ilusion');
  });
});

describe('proposeFamilies', () => {
  it('une nouvelle saison prolonge sa famille ; une ligne sans parent crée une famille au nom de skinlines.json', () => {
    const map = realFamilyMap();
    const { map: next, proposals } = proposeFamilies(map, [
      { lineId: 900, name: 'Star Guardian 2026', skins: [1001] },
      { lineId: 901, name: 'Moonlit Orchard', skins: [1002, 1003] },
    ], lines, opts);
    expect(proposals).toEqual([
      { kind: 'extend', lineId: 900, lineName: 'Star Guardian 2026', familyId: 'star-guardian', familyName: 'Star Guardian', skins: [1001] },
      { kind: 'new', lineId: 901, lineName: 'Moonlit Orchard', familyId: 'moonlit-orchard', familyName: 'Moonlit Orchard', skins: [1002, 1003], ambiguous: [] },
    ]);
    expect(next.families.find((f) => f.id === 'star-guardian')?.lines).toEqual([19, 20, 119, 161, 900]);
    expect(next.families.find((f) => f.id === 'moonlit-orchard')).toMatchObject({ name: 'Moonlit Orchard', lines: [901] });
    expect(next).toMatchObject({ validatedAt: '2026-12-10', cdragonPatch: '16.24' });
    expect(checkFamilyMap(next)).toEqual([]);
    // La table d'origine n'est pas modifiée.
    expect(map.families.find((f) => f.id === 'star-guardian')?.lines).toEqual([19, 20, 119, 161]);
  });

  it('identifiant déjà pris → suffixe de ligne ; nom inconnu → non proposée, table inchangée', () => {
    const map = realFamilyMap();
    const taken = map.families.find((f) => f.lines && f.id === 'academy');
    expect(taken).toBeDefined();
    const r = proposeFamilies(map, [{ lineId: 902, name: 'Academy', skins: [1] }], [], opts);
    // « Academy » est le nom d'une famille : c'est une prolongation, pas un doublon.
    expect(r.proposals[0]).toMatchObject({ kind: 'extend', familyId: 'academy' });
    const clash = proposeFamilies({ ...map, families: map.families.map((f) => (f.id === 'academy' ? { ...f, name: 'Old School' } : f)) }, [{ lineId: 903, name: 'Academy', skins: [1] }], [], opts);
    expect(clash.proposals[0]).toMatchObject({ kind: 'new', familyId: 'academy-903' });
    const none = proposeFamilies(map, [{ lineId: 904, name: null, skins: [5] }], null, opts);
    expect(none.proposals[0]).toMatchObject({ kind: 'skipped', lineId: 904 });
    expect(none.map).toBe(map);
  });

  it('addTargets ajoute sans doublon ; le corps de PR liste chaque proposition', () => {
    const t = { source: 's', receivedAt: '2026-11-27', families: ['A'], documentedGaps: [] };
    expect(addTargets(t, ['A', 'B'])).toEqual({ target: { ...t, families: ['A', 'B'] }, added: ['B'] });
    expect(addTargets(t, ['A']).target).toBe(t);
    const body = renderProposals({
      version: '16.24.1',
      proposals: [
        { kind: 'new', lineId: 901, lineName: 'Moonlit | Orchard', familyId: 'moonlit-orchard', familyName: 'Moonlit Orchard', skins: [1002], ambiguous: ['x'] },
        { kind: 'skipped', lineId: 904, lineName: null, skins: [5], reason: 'nom inconnu' },
      ],
      added: ['Moonlit Orchard'],
      skinName: () => 'Moonlit Ahri',
      familyCounts: () => ({ skins: 7, champions: 6, listed: true }),
    });
    expect(body).toContain('| 901 | Moonlit \\| Orchard | nouvelle famille (ambiguë : x) | `moonlit-orchard` Moonlit Orchard | 7 / 6 | ✔ | 1002 Moonlit Ahri |');
    expect(body).toContain('- Ligne 904 (5) : nom inconnu');
    expect(body).toContain('## Ajoutées à `data/target-families.json`');
  });
});

describe('scénarios de répétition', () => {
  it('se lisent depuis la ligne de commande et refusent une entrée invalide', () => {
    expect(parseScenarios('drop-skin:50011,strip-lines:50011,drop-base:Swain,skinlines-503')).toEqual([
      { kind: 'drop-skin', skinId: 50011 }, { kind: 'strip-lines', skinId: 50011 }, { kind: 'drop-base', alias: 'Swain' }, { kind: 'skinlines-503' },
    ]);
    expect(parseScenarios(undefined)).toEqual([]);
    expect(() => parseScenarios('drop-skin:12')).toThrow(/skinId/);
    expect(() => parseScenarios('drop-base:../x')).toThrow(/alias/);
    expect(() => parseScenarios('explode')).toThrow(/inconnu/);
    expect(scenarioTransform([])).toBeUndefined();
  });
  it('transforment une copie des sources, jamais l’original', () => {
    const t = scenarioTransform(parseScenarios('drop-skin:2001,strip-lines:2002,drop-base:A,skinlines-503'));
    const full = { data: { A: { id: 'A', skins: [{ id: '2000', num: 0 }, { id: '2001', num: 1 }, { id: '2002', num: 2 }] } } };
    expect(t?.('championFull', full)).toEqual({ data: { A: { id: 'A', skins: [{ id: '2002', num: 2 }] } } });
    expect(full.data.A.skins).toHaveLength(3);
    const cd = { 2001: { skinLines: [{ id: 1 }] }, 2002: { skinLines: [{ id: 1 }] } };
    expect(t?.('cdSkins', cd)).toEqual({ 2002: { skinLines: null } });
    expect(() => t?.('cdSkinlines', [])).toThrow(/503/);
    expect(t?.('champion', { x: 1 })).toEqual({ x: 1 });
    expect(() => scenarioTransform(parseScenarios('drop-base:Z'))?.('championFull', full)).toThrow(/Z absent/);
    expect(() => scenarioTransform(parseScenarios('strip-lines:9999'))?.('cdSkins', cd)).toThrow(/9999 absent/);
  });
});
