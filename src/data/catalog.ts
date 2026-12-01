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

export async function fetchJson(url: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, { headers: { Accept: 'application/json' } });
  } catch (cause) {
    throw new CatalogLoadError('The skin catalog could not be reached. Check your connection.', { cause });
  }
  if (!response.ok) throw new CatalogLoadError(`The skin catalog is unavailable (HTTP ${response.status}).`);
  return response.json();
}

/** Résumé affiché par l'en-tête (pastille du patch), l'accueil et le pied de page : lu dans le seul manifeste. */
export interface CatalogInfo {
  readonly version: string;
  readonly cdragonPatch: string;
  /** Date de synchronisation du catalogue publié. */
  readonly syncedAt: string;
  readonly champions: number;
  readonly skins: number;
  /** Gammes proposées dans le sélecteur Skin Lines (au-dessus du seuil, ou épinglées). */
  readonly listedLines: number;
  /**
   * T14 (E6) : `false` si la source des gammes (skinlines.json) était indisponible à la synchro ; le catalogue
   * a été publié avec la dernière table vérifiée, datée de `mapValidatedAt`.
   */
  readonly namesVerified: boolean;
  readonly mapValidatedAt: string;
}

let manifestPending: Promise<Manifest> | null = null;

/**
 * Manifeste `current.json` (préchargé par index.html) : une seule requête par session. L'accueil s'en contente
 * (T12 : il ne télécharge ni ne valide les 2 140 entrées du catalogue). En cas d'échec, la requête est rejouée.
 */
function loadManifest(): Promise<Manifest> {
  manifestPending ??= fetchJson(MANIFEST_URL)
    .then((raw) => {
      const manifest = ManifestSchema.safeParse(raw);
      if (!manifest.success) throw new CatalogLoadError('The skin catalog index is invalid.', { cause: manifest.error });
      return manifest.data;
    })
    .catch((error: unknown) => {
      manifestPending = null;
      throw error;
    });
  return manifestPending;
}

async function load(): Promise<Catalog> {
  const manifest = await loadManifest();
  // Copie à empreinte (`/catalog-files/…`), servie `immutable` : aucune revalidation aux visites suivantes.
  const catalog = CatalogSchema.safeParse(await fetchJson(manifest.path));
  if (!catalog.success) throw new CatalogLoadError('The skin catalog is invalid.', { cause: catalog.error });
  return catalog.data;
}

const toInfo = (m: Manifest): CatalogInfo => ({
  version: m.version,
  cdragonPatch: m.cdragonPatch,
  syncedAt: m.syncedAt,
  champions: m.totals.champions,
  skins: m.totals.skins,
  listedLines: m.totals.lines,
  namesVerified: m.familiesCoverage.namesVerified,
  mapValidatedAt: m.familiesCoverage.mapValidatedAt,
});

/** Manifeste embarqué au build : la pastille, le pied de page et l'accueil s'affichent sans attendre le réseau. */
function builtInfo(): CatalogInfo | null {
  try {
    const m = ManifestSchema.safeParse(JSON.parse(__CATALOG_MANIFEST__));
    return m.success ? toInfo(m.data) : null;
  } catch {
    return null;
  }
}

let info: CatalogInfo | null = builtInfo();

/**
 * Résumé du catalogue (en-tête, accueil, pied de page) : celui du build tout de suite, puis celui de `current.json`
 * s'il diffère. `null` seulement si aucun des deux n'est lisible.
 */
export function useCatalogInfo(): CatalogInfo | null {
  const [value, setValue] = useState(info);
  useEffect(() => {
    let live = true;
    loadManifest().then(
      (m) => {
        info = toInfo(m);
        if (live) setValue(info);
      },
      () => undefined,
    );
    return () => {
      live = false;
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
  manifestPending = null;
}
