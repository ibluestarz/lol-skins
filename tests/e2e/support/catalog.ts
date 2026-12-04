// T13 — Catalogues de test servis à la place du catalogue publié (E7 changement de patch, E9 mini-catalogue).
// Le chargeur de l'application (src/data/catalog.ts) lit `current.json`, puis la copie à empreinte qu'il désigne :
// on remplace les deux, avec un chemin conforme à `/catalog-files/<16 hex>.json` (T12).
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import type { CollectiblesFile, CollectiblesManifest, CollectibleType, ReleasesFile } from '../../../src/catalog/collectibles.ts';
import type { Catalog, Family, Manifest, Skin } from '../../../src/catalog/schema.ts';

const read = (path: string): unknown => JSON.parse(readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8'));

/**
 * T14 — Catalogue des tests. Par défaut, un catalogue **figé** (16.23.1, `tests/fixtures/`) servi à la place du
 * catalogue publié : la synchro automatique publie un nouveau patch sans rien changer aux tests, aux comptes
 * attendus ni aux références visuelles. `E2E_CATALOG=live` (parcours @smoke de la publication) teste le
 * catalogue réellement publié, y compris contre un site servi (`E2E_BASE_URL`).
 */
export const LIVE_CATALOG = process.env.E2E_CATALOG === 'live';
const FROZEN = { manifest: 'tests/fixtures/manifest-16.23.1.json', catalog: 'tests/fixtures/catalog-16.23.1.json' };

let manifestCache: Manifest | null = null;
let catalogCache: Catalog | null = null;
export const publishedManifest = (): Manifest =>
  (manifestCache ??= read(LIVE_CATALOG ? 'public/catalog/current.json' : FROZEN.manifest) as Manifest);
export const publishedCatalog = (): Catalog =>
  structuredClone((catalogCache ??= read(LIVE_CATALOG ? `public/catalog/${publishedManifest().version}/catalog.json` : FROZEN.catalog) as Catalog));

/** Totaux du catalogue servi aux tests (jamais en dur : ils changent à chaque patch en mode `live`). */
export const catalogTotals = () => publishedManifest().totals;

/** T19 — Emotes, icônes et dates : sous-ensemble réel figé, ou fichiers publiés en mode `live`. */
export const frozenCollectibles = () =>
  structuredClone(read('tests/fixtures/collectibles-16.23.json')) as Record<CollectibleType, CollectiblesFile> & { releases: ReleasesFile };

async function serveFrozenCollectibles(page: Page) {
  const data = frozenCollectibles();
  const parts = { emote: 'e'.repeat(16), icon: 'c'.repeat(16), item: 'f'.repeat(16), releases: 'd'.repeat(16) };
  const ref = (name: keyof typeof parts) => ({ path: `/collectibles-files/${parts[name]}.json`, contentHash: `sha256-${parts[name].repeat(4)}` });
  const typeRef = (type: CollectibleType) => ({
    ...ref(type),
    total: data[type].items.length,
    withRarity: data[type].items.filter((i) => i.rarityId).length,
    withTeam: data[type].items.filter((i) => i.team).length,
    withAdded: data[type].items.filter((i) => i.added).length,
  });
  const manifest: CollectiblesManifest = {
    schemaVersion: 1,
    cdragonPatch: data.icon.cdragonPatch,
    emote: typeRef('emote'),
    icon: typeRef('icon'),
    item: typeRef('item'),
    releases: { ...ref('releases'), skins: data.releases.patches.reduce((n, p) => n + p.skins.length, 0), champions: Object.keys(data.releases.champions).length },
  };
  await page.route('**/collectibles/current.json', (route) => route.fulfill({ json: manifest }));
  for (const name of ['emote', 'icon', 'item', 'releases'] as const) {
    await page.route(`**${parts[name]}.json`, (route) => route.fulfill({ json: data[name] }));
  }
}

/** Sert le catalogue figé à la place du catalogue publié (fixture `frozenCatalog`, activée par défaut). */
export async function serveFrozenCatalog(page: Page) {
  const manifest = publishedManifest();
  const catalog = publishedCatalog();
  await page.route('**/catalog/current.json', (route) => route.fulfill({ json: manifest }));
  await page.route('**/catalog-files/*.json', (route) => route.fulfill({ json: catalog }));
  await serveFrozenCollectibles(page);
}

/** Sert `catalog` comme catalogue courant. `fileId` : 16 caractères hexadécimaux, distincts par catalogue. */
export async function serveCatalog(page: Page, catalog: Catalog, fileId: string, manifest: Partial<Manifest> = {}) {
  if (!/^[0-9a-f]{16}$/.test(fileId)) throw new Error(`fileId must be 16 hex characters: ${fileId}`);
  const base = publishedManifest();
  const path = `/catalog-files/${fileId}.json`;
  const listed = catalog.families.filter((f) => f.listed).length;
  await page.route('**/catalog/current.json', (route) =>
    route.fulfill({
      json: {
        ...base,
        version: catalog.version,
        path,
        totals: {
          champions: catalog.champions.length,
          skins: catalog.skins.length,
          bases: catalog.skins.filter((s) => s.isBase).length,
          lines: listed,
        },
        ...manifest,
      },
    }),
  );
  await page.route(`**${path}`, (route) => route.fulfill({ json: catalog }));
}

export const MINI = {
  /** 5 champions, 12 skins : sous le seuil de 6, non proposée. */
  alpha: { id: 'alpha-line', name: 'Alpha Line' },
  /** 6 champions, un skin chacun : au seuil, proposée. */
  beta: { id: 'beta-line', name: 'Beta Line' },
  /** K/DA réel (5 champions, variantes agrégées) : épinglée. Un de ses skins appartient aussi à Beta. */
  kda: { id: 'kda', name: 'K/DA' },
  /** Skin présent dans Beta ET K/DA : il ne doit compter qu'une fois dans l'union. */
  shared: 103015,
} as const;

/**
 * Mini-catalogue E9 (docs/recette.md) construit depuis le catalogue publié : les vrais champions et skins
 * (donc les vraies URL d'image), avec des familles redessinées. Les comptes de famille sont recalculés comme
 * le fait scripts/catalog/families.ts (skins hors base distincts, champions distincts).
 */
export function miniCatalog(): { catalog: Catalog; expected: { alpha: number[]; beta: number[]; kda: number[]; union: number } } {
  const real = publishedCatalog();
  const kda = real.skins.filter((s) => s.familyIds.includes('kda')).map((s) => s.id);
  const kdaChampions = new Set(real.skins.filter((s) => kda.includes(s.id)).map((s) => s.championId));
  const nonBase = (championId: number) => real.skins.filter((s) => s.championId === championId && !s.isBase);

  // Beta : Ahri (le skin partagé) + 5 champions hors K/DA, un skin chacun.
  const betaChampions = [1, 2, 3, 50, 105];
  const beta = [MINI.shared, ...betaChampions.map((c) => (nonBase(c)[0] as Skin).id)];
  // Alpha : 5 autres champions, 12 skins (3 + 3 + 2 + 2 + 2).
  const used = new Set([...kdaChampions, ...betaChampions]);
  const alphaChampions = real.champions.map((c) => c.id).filter((id) => !used.has(id) && nonBase(id).length >= 3).slice(0, 5);
  const alpha = alphaChampions.flatMap((c, i) => nonBase(c).slice(0, i < 2 ? 3 : 2).map((s) => s.id));

  const champions = new Set([...kdaChampions, ...betaChampions, ...alphaChampions]);
  const famOf = (id: number): string[] => {
    const ids: string[] = [];
    if (alpha.includes(id)) ids.push(MINI.alpha.id);
    if (beta.includes(id)) ids.push(MINI.beta.id);
    if (kda.includes(id)) ids.push(MINI.kda.id);
    return ids.sort();
  };
  const skins = real.skins.filter((s) => champions.has(s.championId)).map((s) => ({ ...s, familyIds: s.isBase ? [] : famOf(s.id) }));
  const family = (f: { id: string; name: string }, ids: number[], pinned: boolean): Family => {
    const championCount = new Set(skins.filter((s) => ids.includes(s.id)).map((s) => s.championId)).size;
    return { ...f, skinCount: ids.length, championCount, pinned, listed: pinned || championCount >= 6 };
  };
  const families = [family(MINI.alpha, alpha, false), family(MINI.beta, beta, false), family(MINI.kda, kda, true)].sort((a, b) =>
    a.id < b.id ? -1 : 1,
  );
  const union = new Set([...beta, ...kda]).size;
  return {
    catalog: { ...real, version: '16.23.9', champions: real.champions.filter((c) => champions.has(c.id)), skins, families },
    expected: { alpha, beta, kda, union },
  };
}
