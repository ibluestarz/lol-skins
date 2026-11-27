// T08 — Chargement du catalogue publié (docs/catalogue.md) : `current.json`, puis le catalogue versionné
// qu'il désigne. Les deux sont validés par leur schéma zod à la frontière : une donnée invalide
// devient une erreur affichée (avec « Retry »), jamais un plantage plus loin dans l'éditeur.
// Une seule requête par session ; « Retry » (retryCatalog) oublie un échec et relance.
// T12 (performance) pourra précharger ce module dès l'accueil.

import { type Catalog, CatalogSchema, ManifestSchema } from '../catalog/schema.ts';

const MANIFEST_URL = '/catalog/current.json';

export class CatalogLoadError extends Error {
  override name = 'CatalogLoadError';
}

let pending: Promise<Catalog> | null = null;
let failed = false;

async function fetchJson(url: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, { headers: { Accept: 'application/json' } });
  } catch (cause) {
    throw new CatalogLoadError('The skin catalog could not be reached. Check your connection.', { cause });
  }
  if (!response.ok) throw new CatalogLoadError(`The skin catalog is unavailable (HTTP ${response.status}).`);
  return response.json();
}

async function load(): Promise<Catalog> {
  const manifest = ManifestSchema.safeParse(await fetchJson(MANIFEST_URL));
  if (!manifest.success) throw new CatalogLoadError('The skin catalog index is invalid.', { cause: manifest.error });
  const catalog = CatalogSchema.safeParse(await fetchJson(manifest.data.path));
  if (!catalog.success) throw new CatalogLoadError('The skin catalog is invalid.', { cause: catalog.error });
  return catalog.data;
}

/**
 * Promesse stable pour `use()` de React : la même à chaque rendu, y compris rejetée. Sinon chaque
 * nouveau rendu relancerait une requête et l'écran resterait sur le squelette au lieu d'afficher l'erreur.
 */
export function loadCatalog(): Promise<Catalog> {
  pending ??= load().catch((error: unknown) => {
    failed = true;
    throw error;
  });
  return pending;
}

/** « Retry » : oublie un échec pour que le prochain `loadCatalog()` relance vraiment la requête. */
export function retryCatalog(): void {
  if (!failed) return;
  failed = false;
  pending = null;
}
