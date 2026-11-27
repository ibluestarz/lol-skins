# T06 — Normaliser les familles, agréger les variantes et appliquer le seuil

**Dépend de :** T05 · **Statut :** Fait (vérifié)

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

## Écarts et décisions (27/11/2026)

Entrées absentes : `data/family-map.json`, `data/target-families.json` et `docs/familles-cibles.md` n'existaient pas (pas de dossier `data/`). Avec l'accord du porteur du projet, la table a été **dérivée** de `skinlines.json` (par ID) et **documentée**, et la liste cible a été fournie par lui le 27/11.

1. **107 familles cibles, pas 106.** La liste fournie compte 107 noms. Le calcul en propose exactement 107 : les mêmes, sans aucun écart (`reports/families-diff.md`).
2. **Table dans `scripts/family-map.json`** (le Périmètre du ticket), à côté de `overrides.json`, et non dans `data/` comme le disait le Point de départ. Les `id` sont figés, car ils entrent dans les clés de brouillon. La table a été générée une seule fois, puis relue : elle n'est jamais recalculée depuis les noms. Chaque ligne de `skinlines.json` est soit dans une famille, soit dans `ignoredLines` : une ligne nouvelle est donc toujours repérée.
3. **Regroupements par ID**, chacun justifié dans `docs/familles-cibles.md` §2 : Star Guardian (4 saisons), World Champions (15 années, distinct de World Championship), Lunar Revel (3 lignes), Pentakill, Spirit Blossom, Arcade, Bilgewater, Crystalis, Nightbringer and Dawnbringer. « arcticops » est affiché « Arctic Ops ».
4. **PsyOps = ligne 133**, pas 134 (134 est Black Rose Group, 5 champions).
5. **« Classic » (project_jade)** : rien à trancher. Les entrées `60xxxxxx` sont exclues du catalogue depuis T05 (G06). La ligne 234 « Classic » ne contient qu'un vrai skin Data Dragon (96065) : c'est une famille ordinaire, non proposée.
6. **K/DA Firestarter / ALL OUT** : ils n'ont pas de ligne propre (G07). `kda` = ligne 91, `pinned`. Le scénario 4 est couvert par un test synthétique (deux lignes dans `kda`, compté une fois).
7. **Legacy = champ `isLegacy`** (étape 4 bis, G08) : 422 skins, 141 champions. La ligne 167 est ignorée, avec sa raison.
8. **Toutes les familles sont publiées** (202), avec `listed`. Ainsi T09 peut rouvrir un brouillon dont la famille est passée sous le seuil (T01 D10).
9. **Repli (étape 5).** L'appartenance vient de `skins.json`, déjà obligatoire depuis T05. Si seul `skinlines.json` tombe, la synchro publie quand même, avec `familiesCoverage.namesVerified: false` et la date et le patch de la table. Les skins ne sont jamais bloqués : une ligne inconnue laisse le skin sans famille, la `coverage` baisse et l'écart va au rapport.
10. **Schéma 2.** Les skins gagnent `rarityId` et `familyIds`, le catalogue `families[]`, le manifeste `familiesCoverage`. Un catalogue publié en v1 est lu sans validation stricte, pour la comparaison et la chaîne `previous`, puis remplacé ; `catalog:validate` le refuse tant qu'il n'est pas resynchronisé.
11. **Contrat T01 tenu.** `scripts/rules-examples.mjs` lit la même table, passée en paramètre (l'import reste sans effet). Chaque synchro vérifie que la rareté et les familles de chaque skin, et les compteurs de chaque famille, sont identiques à la référence. La fixture est régénérée : mêmes exemples, plus `details.kda`, `details.families` et 3 contrôles (22 au total).
12. **CI** : `catalog:check-families` est ajouté à `pnpm check` et à la CI, qui vérifie aussi que `reports/families-diff.md` versionné est à jour.
13. **Pas d'interface dans ce ticket** : T06 ne produit que des données, donc aucune maquette ni aucun écran n'est concerné. L'affichage des familles relève de T09.

## Scénarios → preuves

| Scénario | Preuve |
|---|---|
| 5 champions (même 12+ skins) masquée, 6 proposée | `families.test.ts` (15 skins / 5 champions → `listed: false` ; 6 → `true`) ; catalogue : 24 familles de 5 champions non `pinned`, toutes masquées |
| K/DA à 5 champions proposé | `families.test.ts`, `build.test.ts`, test « catalogue publié du dépôt » (23 / 5, `pinned`, `listed`) ; contrôle T01 n° 20 |
| Patch figé : 106 (107) familles cibles présentes et proposées | `pnpm catalog:check-families` : 107/107, 0 écart ; `families-check.test.ts` |
| Skin dans K/DA et K/DA ALL OUT compté une fois | `families.test.ts` (deux lignes de `kda` → `skinCount` 2, pas 3) |
| Nouvelle ligne inconnue → rapport, aucune famille | `families.test.ts` ; `sync.test.ts` (ligne 9999 sur 50032 → rapport, avertissement, `coverage` < 1, famille d'origine seule) |

## Journal de vérification (27/11/2026, Node 22, pnpm 12.23.0)

- `pnpm catalog:sync --version 16.23.1` : `published` (schéma 1 → 2). 202 familles, 107 proposées, couverture 100 %, 0 ligne inconnue, 0 rareté inconnue. Raretés = fixture T01 (transcendent 3, exalted 5, ultimate 7, mythic 173, legendary 129, epic 1 006, rare 19, standard 625). Images : 4 287 HEAD en 200. `contentHash` `sha256-0cf65bb3…e755`. Seconde passe : `unchanged`. Catalogue : 312 Ko, 44 Ko en gzip.
- `reports/reconcile-16.23.1.json` : vide pour tout ce qui demande une action ; restent, justifiés, 2 lignes ignorées (0, 167), 393 skins dans plusieurs familles (des skins Legacy, plus 56007 Old God Nocturne) et 1 famille vide (True Warrior, 185 : aucun skin ne porte cette ligne).
- `pnpm catalog:check-families` : 107/107, 0 écart.
- `node scripts/rules-examples.mjs --out reports/rules-examples.json` : 22/22 contrôles, deux passages identiques octet pour octet, exemples `lines` inchangés (SG 39, PROJECT 33, PROJECT + SG 72, Elderwood + Coven 43).
- `probe-sources.ts` : 56/56 contrôles ; seuls les textes de suite G06, G07 et G08 de `gaps.md` changent.
- Contrôle manuel : Swain et Fizz (raretés identiques à `docs/regles.md` §6), Star Guardian 39/27, PROJECT 33/28, Program 6/6, Blood Moon 25/23, K/DA 23/5 : voir `docs/familles-cibles.md` §6, valeurs figées dans `sync.test.ts`.
