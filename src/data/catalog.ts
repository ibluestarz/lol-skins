// T08 — Chargement du catalogue publié (docs/catalogue.md) : `current.json`, puis le catalogue versionné
// qu'il désigne. Les deux sont validés par leur schéma zod à la frontière : une donnée invalide
// devient une erreur affichée (avec « Retry »), jamais un plantage plus loin dans l'éditeur.
// Une seule requête par session ; « Retry » (retryCatalog) oublie un échec et relance.
// T12 (performance) pourra précharger ce module dès l'accueil.

import { useEffect, useState } from 'react';
import { type Catalog, CatalogSchema, type Manifest, ManifestSchema } from '../catalog/schema.ts';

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

/** Résumé affiché par l'en-tête (pastille du patch), l'accueil et le pied de page, une fois le catalogue chargé. */
export interface CatalogInfo {
  readonly version: string;
  readonly cdragonPatch: string;
  /** Date de synchronisation du catalogue publié (manifeste). */
  readonly syncedAt: string;
  readonly champions: number;
  readonly skins: number;
  /** Gammes proposées dans le sélecteur Skin Lines (au-dessus du seuil, ou épinglées). */
  readonly listedLines: number;
}

let info: CatalogInfo | null = null;
const infoListeners = new Set<() => void>();

async function load(): Promise<Catalog> {
  const manifest = ManifestSchema.safeParse(await fetchJson(MANIFEST_URL));
  if (!manifest.success) throw new CatalogLoadError('The skin catalog index is invalid.', { cause: manifest.error });
  const catalog = CatalogSchema.safeParse(await fetchJson(manifest.data.path));
  if (!catalog.success) throw new CatalogLoadError('The skin catalog is invalid.', { cause: catalog.error });
  setInfo(manifest.data, catalog.data);
  return catalog.data;
}

function setInfo(manifest: Manifest, catalog: Catalog): void {
  info = {
    version: catalog.version,
    cdragonPatch: catalog.cdragonPatch,
    syncedAt: manifest.syncedAt,
    champions: catalog.champions.length,
    skins: catalog.skins.length,
    listedLines: catalog.families.filter((f) => f.listed).length,
  };
  for (const l of infoListeners) l();
}

/**
 * Résumé du catalogue pour l'en-tête, l'accueil et le pied de page. Lance le chargement s'il n'a pas eu lieu
 * (une seule requête par session) ; `null` tant qu'il n'est pas arrivé, ou s'il a échoué.
 */
export function useCatalogInfo(): CatalogInfo | null {
  const [value, setValue] = useState(info);
  useEffect(() => {
    const update = () => {
      setValue(info);
    };
    infoListeners.add(update);
    loadCatalog().then(update, () => undefined);
    return () => {
      infoListeners.delete(update);
    };
  }, []);
  return value;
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
