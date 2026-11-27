// T05 — Outils de test : fixture réduite (données réelles 16.23.1) et faux réseau.

import { readFileSync } from 'node:fs';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BASE_SKIN_NAME, CATALOG_SCHEMA_VERSION, type Catalog, type Overrides, OverridesSchema } from '../../src/catalog/schema.ts';
import { catalogHash } from './canonical-json.ts';
import { type FamilyMap, FamilyMapSchema } from './families.ts';
import type { FetchLike } from './net.ts';
import { DDRAGON, sourceUrls } from './sync.ts';

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const FIXTURES = join(REPO_ROOT, 'scripts/catalog/__fixtures__');

export interface RawSkin { id: string; num: number; name: string; chromas?: boolean; parentSkin?: number }
export interface RawChampion { id: string; key: string; name: string; skins: RawSkin[] }
export interface RawFull { type: string; format: string; version: string; data: Record<string, RawChampion> }
export interface RawIndex { type: string; format: string; version: string; data: Record<string, { id: string; key: string; name: string }> }

const read = (name: string): unknown => JSON.parse(readFileSync(join(FIXTURES, name), 'utf8'));

/** Copie fraîche de la fixture : chaque test peut la modifier. */
export function fixture(): {
  full: RawFull;
  index: RawIndex;
  cdSkins: Record<string, unknown>;
  cdSkinlines: { id: number; name: string }[];
  versions: string[];
} {
  return {
    full: read('championFull.json') as RawFull,
    index: read('champion.json') as RawIndex,
    cdSkins: read('cd-skins.json') as Record<string, unknown>,
    cdSkinlines: read('cd-skinlines.json') as { id: number; name: string }[],
    versions: read('versions.json') as string[],
  };
}

/** Table canonique réelle (scripts/family-map.json). */
export const realFamilyMap = (): FamilyMap =>
  FamilyMapSchema.parse(JSON.parse(readFileSync(join(REPO_ROOT, 'scripts/family-map.json'), 'utf8')));

export const realOverrides = (): Overrides =>
  OverridesSchema.parse(JSON.parse(readFileSync(join(REPO_ROOT, 'scripts/overrides.json'), 'utf8')));

/** IDs attendus (docs/regles.md §6). */
export const SWAIN_IDS = [50000, 50001, 50002, 50003, 50004, 50011, 50012, 50021, 50032, 50033, 50042];
export const FIZZ_IDS = [105000, 105001, 105002, 105003, 105004, 105008, 105009, 105010, 105014, 105015, 105016, 105025, 105026, 105035];

/** Images de Fiddlesticks qui n'existent qu'avec la casse historique (gaps G11). */
export const G11_STANDARD_MISSING = new Set([
  'loading/Fiddlesticks_9.jpg', 'loading/Fiddlesticks_27.jpg', 'splash/Fiddlesticks_27.jpg',
  'loading/Fiddlesticks_37.jpg', 'splash/Fiddlesticks_37.jpg', 'loading/Fiddlesticks_46.jpg', 'splash/Fiddlesticks_46.jpg',
]);

/** Comportement par défaut des images : 200, sauf les 7 URL standard de G11 (403, comme le CDN). */
export const g11Images = (url: string): number =>
  [...G11_STANDARD_MISSING].some((p) => url.endsWith(`/champion/${p}`)) ? 403 : 200;

export interface FakeNet {
  fetch: FetchLike;
  calls: { method: string; url: string }[];
}

/**
 * Faux réseau : `json` associe une URL à un corps (ou à une fonction appelée à chaque requête,
 * qui peut renvoyer un statut pour simuler une panne) ; les autres URL sont des images.
 */
export function fakeNet(
  json: Record<string, unknown>,
  images: (url: string) => number = g11Images,
): FakeNet {
  const calls: FakeNet['calls'] = [];
  const fetch: FetchLike = (url, init) => {
    const method = init?.method ?? 'GET';
    calls.push({ method, url });
    if (url in json) {
      const body = json[url];
      const value: unknown = typeof body === 'function' ? (body as () => unknown)() : body;
      if (typeof value === 'number') return Promise.resolve(new Response(null, { status: value }));
      return Promise.resolve(new Response(JSON.stringify(value), { status: 200, headers: { 'content-type': 'application/json' } }));
    }
    if (url.startsWith(`${DDRAGON}/cdn/img/`)) {
      return Promise.resolve(new Response(method === 'HEAD' ? null : 'jpg', { status: images(url) }));
    }
    return Promise.resolve(new Response(null, { status: 404 }));
  };
  return { fetch, calls };
}

/** Routes JSON de la fixture pour une version donnée. */
export function routes(data: ReturnType<typeof fixture>, version = '16.23.1'): Record<string, unknown> {
  const u = sourceUrls(version, 'en_US');
  return {
    [`${DDRAGON}/api/versions.json`]: data.versions,
    [u.championFull]: data.full,
    [u.champion]: data.index,
    [u.cdSkins]: data.cdSkins,
    [u.cdSkinlines]: data.cdSkinlines,
  };
}

/** Racine de dépôt temporaire avec `scripts/overrides.json` et `scripts/family-map.json`. */
export async function tempRoot(overrides: Overrides = realOverrides(), familyMap: FamilyMap = realFamilyMap()): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'los-catalog-'));
  await mkdir(join(root, 'scripts'), { recursive: true });
  await writeFile(join(root, 'scripts/overrides.json'), JSON.stringify(overrides));
  await writeFile(join(root, 'scripts/family-map.json'), JSON.stringify(familyMap));
  return root;
}

/** Catalogue synthétique valide : `champions` champions de `perChampion` entrées (base comprise). */
export function syntheticCatalog(champions: number, perChampion: number, version = '16.23.1'): Catalog {
  const body = {
    schemaVersion: CATALOG_SCHEMA_VERSION as typeof CATALOG_SCHEMA_VERSION,
    version,
    cdragonPatch: version.split('.').slice(0, 2).join('.'),
    locale: 'en_US',
    champions: Array.from({ length: champions }, (_, i) => ({ id: i + 1, alias: `Champ${i + 1}`, name: `Champ ${i + 1}` })),
    skins: Array.from({ length: champions }, (_, i) =>
      Array.from({ length: perChampion }, (_, n) => ({
        id: (i + 1) * 1000 + n,
        championId: i + 1,
        num: n,
        name: n === 0 ? BASE_SKIN_NAME : `Skin ${n} Champ ${i + 1}`,
        isBase: n === 0,
        rarityId: n === 0 ? null : ('epic' as const),
        familyIds: [] as string[],
      })),
    ).flat(),
    families: [],
  };
  return withHash(body);
}

/** Recalcule l'empreinte après modification d'un catalogue de test. */
export function withHash(c: Omit<Catalog, 'contentHash'> & { contentHash?: string }): Catalog {
  const { schemaVersion, version, cdragonPatch, locale, champions, skins, families } = c;
  const body = { schemaVersion, version, cdragonPatch, locale, champions, skins, families };
  return { schemaVersion, version, cdragonPatch, locale, contentHash: catalogHash(body), champions, skins, families };
}
