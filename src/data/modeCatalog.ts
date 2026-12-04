// T19 — Catalogue d'un mode : celui des skins, plus ce que le mode utilise (emotes, icônes ou dates de sortie).
// Chaque fichier n'est téléchargé que par le mode qui s'en sert. Les dates sont facultatives : absentes, seul le tri
// par date disparaît. Les cartes d'un mode d'objets, elles, sont indispensables (erreur et « Try again »).
import {
  type CollectiblesFile,
  CollectiblesFileSchema,
  type CollectiblesManifest,
  CollectiblesManifestSchema,
  ReleasesFileSchema,
} from '../catalog/collectibles.ts';
import { type Catalog, type CollectibleType, collectibleTypeOf, type ModeId } from '../domain/model.ts';
import { CatalogLoadError, fetchJson, loadCatalog, retryCatalog } from './catalog.ts';

/** Au-delà, l'éditeur s'ouvre sans le tri par date plutôt que d'attendre. */
const RELEASES_TIMEOUT_MS = 3000;

let manifest: Promise<CollectiblesManifest> | null = null;
const pending = new Map<CollectibleType | 'skins', Promise<Catalog>>();
const failed = new Set<CollectibleType | 'skins'>();

function loadManifest(): Promise<CollectiblesManifest> {
  manifest ??= fetchJson('/collectibles/current.json')
    .then((raw) => CollectiblesManifestSchema.parse(raw))
    .catch((error: unknown) => {
      manifest = null;
      throw error;
    });
  return manifest;
}

async function withReleases(): Promise<Catalog> {
  const late = new Promise<null>((resolve) => setTimeout(resolve, RELEASES_TIMEOUT_MS, null));
  const releases = loadManifest()
    .then(async (m) => ReleasesFileSchema.parse(await fetchJson(m.releases.path)))
    .catch(() => null);
  const [catalog, dates] = await Promise.all([loadCatalog(), Promise.race([releases, late])]);
  return dates ? { ...catalog, releases: dates } : catalog;
}

async function withCollectibles(type: CollectibleType): Promise<Catalog> {
  const items = loadManifest().then(async (m): Promise<CollectiblesFile> => {
    const ref = m[type];
    if (!ref) throw new Error(`${type}: not published yet`);
    return CollectiblesFileSchema.parse(await fetchJson(ref.path));
  });
  const [catalog, file] = await Promise.all([
    loadCatalog(),
    items.catch((cause: unknown) => {
      throw new CatalogLoadError('This catalog is unavailable.', { cause });
    }),
  ]);
  return { ...catalog, collectibles: { patch: file.cdragonPatch, [type]: file.items } };
}

/** Promesse stable par mode (exigée par `use()`), y compris rejetée ; « Try again » passe par `retryModeCatalog`. */
export function loadModeCatalog(mode: ModeId): Promise<Catalog> {
  const type = collectibleTypeOf(mode);
  const key = type ?? 'skins';
  let promise = pending.get(key);
  if (!promise) {
    promise = (type ? withCollectibles(type) : withReleases()).catch((error: unknown) => {
      failed.add(key);
      throw error;
    });
    pending.set(key, promise);
  }
  return promise;
}

export function retryModeCatalog(): void {
  retryCatalog();
  for (const key of failed) pending.delete(key);
  failed.clear();
}
