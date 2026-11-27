# T12 — Optimiser catalogue complet, images et tableau très rempli

**Dépend de :** T08–T11 · **Statut :** À faire

## Objectif
Rester fluide avec tout le catalogue (plusieurs milliers d'entrées) et un rang de plusieurs centaines de cartes.

## Périmètre
Chargement du catalogue, images, rendu de la réserve et des rangs.

## Étapes
1. Une seule requête `catalog.json` (gzip/brotli, `Cache-Control: immutable` sur le chemin versionné) et aucun appel par champion.
2. Images : `loading="lazy"`, `decoding="async"`, tailles fixes, `fetchpriority` bas hors écran, remplacement nommé en cas d'erreur.
3. Réserve : pagination « Show more » par 48 (comme le prototype) ou virtualisation compatible avec dnd-kit.
4. Rangs : `content-visibility: auto` par ligne, mémoïsation des cartes.
5. Mesures : LCP, INP, temps de rendu d'un rang de 500 cartes, sur un mobile milieu de gamme (Chrome throttling 4×) et sur bureau.

## Scénarios
- Étant donné le mode Full avec 500 cartes en S, quand je glisse une carte, alors l'INP reste sous 200 ms.
- Étant donné 3G rapide, alors l'accueil est interactif en moins de 3 s.

## Vérification
`reports/perf.md` : Lighthouse et traces Playwright, desktop et mobile.

## Définition de terminé
Mesures de chargement et de fluidité consignées, objectifs atteints ou écarts justifiés.
