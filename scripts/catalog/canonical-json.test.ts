import { describe, expect, it } from 'vitest';
import { canonicalJson, catalogHash, formatRecords, sha256 } from './canonical-json.ts';
import { syntheticCatalog } from './test-helpers.ts';

describe('canonicalJson', () => {
  it('trie les clés par point de code, à toute profondeur, sans blanc', () => {
    expect(canonicalJson({ b: 1, a: { d: [true, null], c: 'x' }, B: 2 })).toBe('{"B":2,"a":{"c":"x","d":[true,null]},"b":1}');
  });
  it('omet les propriétés undefined comme JSON.stringify', () => {
    expect(canonicalJson({ a: undefined, b: 1 })).toBe('{"b":1}');
  });
  it.each([[Number.NaN], [Infinity], [new Date(0)], [new Map()], [[undefined]], [() => 1]])('refuse %s', (v) => {
    expect(() => canonicalJson(v)).toThrow(TypeError);
  });
});

describe('catalogHash', () => {
  it('SHA-256 connu', () => {
    expect(sha256('{}')).toBe('sha256-44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a');
  });
  it("ignore l'ordre des clés et contentHash lui-même", () => {
    const c = syntheticCatalog(3, 4);
    const reordered = { families: c.families, skins: c.skins, champions: c.champions, locale: c.locale, cdragonPatch: c.cdragonPatch, version: c.version, schemaVersion: c.schemaVersion, contentHash: 'autre' };
    expect(catalogHash(reordered)).toBe(c.contentHash);
  });
  it('change dès que le contenu change', () => {
    const c = syntheticCatalog(3, 4);
    expect(catalogHash({ ...c, skins: c.skins.slice(1) })).not.toBe(c.contentHash);
  });
});

describe('formatRecords', () => {
  it('une entrée par ligne, et relit à l’identique', () => {
    const c = syntheticCatalog(2, 3);
    const text = formatRecords(c);
    expect(JSON.parse(text)).toEqual(c);
    expect(text.endsWith('}\n')).toBe(true);
    expect(text.split('\n').filter((l) => l.startsWith('    {"id":')).length).toBe(2 + 6);
  });
});
