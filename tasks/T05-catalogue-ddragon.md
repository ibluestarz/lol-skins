# T05 — Générer champions, skins, illustrations et manifeste depuis Data Dragon

**Dépend de :** T02, T03 · **Statut :** À faire

## Objectif
Un catalogue statique complet pour une version Data Dragon figée, produit hors chargement de page.

## Périmètre
`scripts/sync-catalog.ts` et `scripts/validate-catalog.ts`. Schéma défini dans `docs/catalogue.md`. Gammes exclues (T06).

## Entrées
Routes Data Dragon, `scripts/overrides.json` (correctifs sourcés issus de `reports/gaps.md`).

## Sorties
`public/catalog/{version}/catalog.json`, `public/catalog/current.json`, `reports/sync-{version}.json` (totaux, durées, échecs).

## Point de départ
`data/catalog-import.json` (CommunityDragon, 173 champions, 2 140 entrées) sert de référence : la synchro Data Dragon doit retrouver les mêmes IDs et signaler chaque écart dans `reports/gaps.md`.

## Étapes
1. Résoudre `versions[0]`, la figer, l'écrire dans le manifeste avec `locale` et `syncedAt`.
2. Lire l'index, puis les fiches (concurrence 6, reprises).
3. Mapper `skins[]` : `id` (int), `num`, `name` (base → « Base skin » en UI), `isBase = num === 0`. Ignorer `chromas`.
4. Construire les URLs d'image depuis `alias` et `num`.
5. Valider (zod) l'unicité, une base par champion et les relations. Comparer au catalogue précédent.
6. Calculer `contentHash` (SHA-256 du JSON canonique).

## Scénarios
- Étant donné la version figée, quand je synchronise, alors Swain et Fizz ont chacun exactement une base et toutes leurs entrées non chroma.
- Étant donné un champion avec des `num` à trous (0, 1, 2, 11…), alors les URLs utilisent ces `num` et répondent 200.
- Étant donné une baisse de 5 % du nombre de skins, alors la validation échoue et `current.json` ne change pas.

## Vérification
`pnpm catalog:sync && pnpm catalog:validate`. Tests Vitest sur une fixture réduite. HEAD sur un échantillon d'images.

## Définition de terminé
Catalogue complet du patch, IDs uniques, une base par champion, rapport de synchro archivé.
