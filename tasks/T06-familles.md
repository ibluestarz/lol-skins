# T06 — Normaliser les familles, agréger les variantes et appliquer le seuil

**Dépend de :** T05 · **Statut :** À faire

## Objectif
Des familles canoniques fiables, avec des compteurs exacts et le seuil de 6 champions distincts appliqué, sans jamais deviner. Le résultat doit correspondre à la liste cible `data/target-families.json` (106 familles).

## Périmètre
Adaptateur CommunityDragon, `scripts/family-map.json`, rapport de rapprochement, repli hors ligne.

## Entrées
`skinlines.json` et `champions/{key}.json` pour le patch compatible. `reports/skinline-proof.md` (T02). `docs/familles-cibles.md` et `data/target-families.json`.

## Sorties
`familyIds` sur chaque skin, `families[]` avec `skinCount`, `championCount`, `pinned`, `listed`, `reports/reconcile-{version}.json`, `reports/families-diff.md`, `manifest.familiesCoverage`.

## Point de départ
`data/family-map.json` existe déjà : 107 familles, 106 sur 106 conformes à la liste cible sur l'import du 27/11. À faire : confirmer les noms avec `skinlines.json`, trancher PsyOps (134) et les entrées « Classic » (project_jade), puis porter le script en TS.

## Rareté (même adaptateur)
Extraire `rarity` → `rarityId` selon le tableau de `docs/catalogue.md`. Une valeur inconnue va au rapport. La rareté n'est jamais devinée.

## Étapes
1. Charger et normaliser (`skinLines: null` → [], IDs en int, noms trimés).
2. Joindre sur l'ID de skin et lister les IDs sans correspondance.
3. Appliquer `family-map.json` : toutes les saisons Star Guardian → `star-guardian` ; K/DA, K/DA ALL OUT, K/DA Firestarter (une fois l'ID vérifié) → `kda` ; Program et PROJECT séparés.
4. Compter les skins et les champions distincts, hors bases et chromas, après union. `listed = championCount >= 6 || pinned` (K/DA est `pinned`).
4 bis. Legacy : source à confirmer en T02 (champ legacy CommunityDragon ou liste sourcée), indépendante de `skinlines.json`. World Champions et World Championship restent distincts. Les familles composites (Lunar Revel, Nightbringer and Dawnbringer…) sont regroupées par ID, jamais par le nom.
4 ter. `pnpm catalog:check-families` compare le calcul à la liste cible et écrit `reports/families-diff.md`.
5. Si la source tombe : garder le dernier mapping validé, publier sa date et sa couverture, ne pas bloquer les skins.

## Scénarios
- Étant donné une fixture avec une famille couvrant 5 champions (même avec 12 skins) et une couvrant 6 champions, alors seule la seconde est proposée.
- Étant donné K/DA couvrant 5 champions, alors K/DA est quand même proposé.
- Étant donné le patch figé, quand je lance `catalog:check-families`, alors chacune des 106 familles cibles est présente et listée, ou l'écart est documenté avec sa source.
- Étant donné un skin présent dans K/DA et dans K/DA ALL OUT, alors il compte une seule fois dans `kda`.
- Étant donné un nouvel ID de gamme inconnu, alors il apparaît au rapport et n'est rattaché à aucune famille.

## Vérification
Tests Vitest sur fixtures, contrôle manuel sur Swain, Fizz, Star Guardian, PROJECT et Blood Moon.

## Définition de terminé
K/DA unifié et toujours proposé, saisons Star Guardian réunies, familles de 5 champions masquées et de 6 visibles, les 106 familles cibles présentes ou leurs écarts justifiés, rapports vides ou justifiés.
