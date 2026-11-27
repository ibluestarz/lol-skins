# T07 — Modèle d'état, cinq périmètres et invariants

**Dépend de :** T03, T05, T06 · **Statut :** Fait (vérifié)

## Objectif
`src/domain/` en TS pur, couvert par des tests, qui reproduit les règles du prototype.

## Périmètre
`model.ts`, `scope.ts`, `ranking.ts`, `search.ts`. Aucune dépendance UI.

## Entrées
`docs/regles.md` (T01), implémentation de référence `scripts/rules-examples.mjs` et fixture `reports/rules-examples.json` (exemples à rejouer), méthodes du prototype : `eligible`, `dkey`, `newDraft`, `placeCard`, `unrank`, `dedupe`, `poolVals`, `norm`.

## Sorties
Les modules listés et `domain/*.test.ts`.

## Étapes
1. Types : `Champion`, `Skin`, `Family`, `Catalog`, `Draft { schemaVersion, catalogVersion, mode, scope, title, tiers: {id,label,color,items: CardKey[]}[], choice: Record<ChampionId, SkinId> }`.
2. `eligibleKeys(catalog, mode, scope)` et `draftKey(mode, scope)` avec tri canonique.
3. `place`, `unrank`, `moveTier`, `deleteTier` (renvoie les clés libérées), `reset`. Toutes pures, renvoient un nouveau Draft, puis appellent `assertUnique`.
4. `pool(draft, catalog, {search, sort, group})`, jamais stocké.
5. `carryOver(prev, mode, scope)` pour une sélection voisine.

## Scénarios
- Étant donné Swain + Fizz, `eligibleKeys` renvoie la somme exacte avec deux bases.
- Étant donné un déplacement dans le même rang vers une position postérieure, alors l'index final tient compte du retrait.
- Étant donné un brouillon contenant une clé en double (données corrompues), `assertUnique` la retire et le signale.

## Vérification
`pnpm test` : couverture ≥ 90 % sur `domain/`.

## Définition de terminé
Tests d'unicité, d'union et de cardinalité verts sur un catalogue figé.

---

## Livré (27/11/2026)

| Fichier | Contenu |
|---|---|
| `src/domain/model.ts` | `ModeId`/`MODE_IDS`/`MODE_TITLES`, `Selection` (union discriminée par mode), `Tier`, `Draft`, `DRAFT_SCHEMA_VERSION = 1`, `DEFAULT_TIERS` (S–D, couleurs de `design/claude/design.md`), `indexCatalog` (accès O(1), mémoïsé par catalogue). `Catalog`, `Champion`, `Skin`, `Family`, `RarityId` sont réexportés depuis `src/catalog/schema.ts`, jamais redéfinis. |
| `src/domain/scope.ts` | Portage de `canonicalize`, `draftKey`, `eligibleKeys`, `DRAFT_KEY_RE` ; plus `tryCanonicalize` (sans exception), `parseDraftKey`, `eligibleFor` (mémoïsé), `scopeStats` (« N skins · M champions »), `defaultTitle`, `ScopeError`. |
| `src/domain/ranking.ts` | `newDraft`, `reset`, `carryOver`, `locate`, `place`, `unrank`, `chooseSkin`, `addTier`, `renameTier`, `recolorTier`, `moveTier`, `deleteTier` (→ `freed`), `dedupe`, `rankedKeys`. |
| `src/domain/search.ts` | `norm`, `queryTokens`, `resolveCard` (dont « Unavailable entry »), `pool` (recherche, 5 tris, groupement, compteurs `eligible`/`unranked`/`matched`). |
| `src/domain/*.test.ts` | 153 tests (4 fichiers) sur le catalogue figé `public/catalog/16.23.1/catalog.json`, validé par `CatalogSchema` (`src/domain/__fixtures__/catalog.ts`). |
| Outillage | `@vitest/coverage-v8` 5.1.2 (pair exact de vitest 5.1.2). `vitest.config.ts` : couverture activée sur `src/domain/**`, seuils 90 % (lignes, instructions, fonctions, branches), donc `pnpm test` échoue en dessous. `tsconfig.node.json` vérifie aussi `src/catalog` sans le DOM ; `tsconfig.app.json` exclut `src/**/__fixtures__/**` (lecture `node:fs`). |

## Remise en question du ticket et décisions

| # | Ticket | Décision | Raison |
|---|---|---|---|
| R1 | Chaque opération « appelle `assertUnique` ». | Les opérations sont **uniques par construction** (`place` retire la clé de partout avant d'insérer, rien d'autre n'ajoute de clé). La réparation s'appelle `dedupe` (nom du prototype) et sert à la frontière de chargement (T11). Elle renvoie `{ draft, duplicates, renamedTiers }` et répare aussi les ids de rang en double. | Réparer en silence après chaque opération masquerait un bogue au lieu de le révéler. La preuve est un test aléatoire déterministe (mulberry32, 4 × 400 opérations), qui vérifie à chaque pas l'unicité, l'union rangs ∪ réserve = éligibles, l'intersection vide, la cardinalité et `dedupe(d).draft === d`. « assert » laisse croire qu'on lève une erreur, alors que la fonction retire et signale. |
| R2 | `draftKey(mode, scope)` sans catalogue. | `canonicalize(catalog, mode, scope)` valide, puis `draftKey(selection)` construit la clé. `draftKey` refuse une sélection non canonique (non triée, en double, `multi` à un champion) et vérifie la grammaire. | Sans catalogue, on ne peut pas rejeter un champion ou une famille inconnus (§5.2 : un périmètre invalide ne produit jamais de clé). |
| R3 | `canonicalize` lève une erreur (référence). | En plus : `tryCanonicalize` renvoie `{ ok:false, issue }` avec les identifiants inconnus, et `parseDraftKey` lit une clé stockée sans catalogue. | T11 doit afficher « Unavailable entry » au lieu de planter (regles §8). |
| R4 | `carryOver(prev, mode, scope)`. | `carryOver(prev, catalog, mode, scope)`. | L'éligibilité dépend du catalogue. Les rangs ne sont reportés qu'entre modes par skin (§8). La structure des rangs (ids, libellés, couleurs) est gardée dans tous les cas. Même clé canonique → même brouillon. |
| R5 | Index de `place` non défini. | `index` = position **finale**, après retrait de l'ancienne place, bornée ; sans index : en dernier. | C'est la sémantique d'`arrayMove` (dnd-kit, T08) et du MoveDialog (« S, 1 of 2 »). Scénario : dans [a,b,c,d], `place(a, 2)` donne [b,c,a,d]. |
| R6 | Seules quelques opérations sont listées. | Ajout de `addTier`, `renameTier`, `recolorTier`, `chooseSkin` (méthode `choose()` du prototype citée par T10), `locate`, `resolveCard`, `scopeStats`, `defaultTitle`. | T08 (TierMenu), T09 (compteur) et T10 (sélecteur de skin) en ont besoin. Les ranger dans le domaine les garde pures et testées. |
| R7 | — | Une opération sans effet renvoie **le même objet**. | La pile Undo de T11 peut ignorer les non-changements, et React évite un rendu. |
| R8 | — | Garde-fous : clé de carte du mauvais type (`championId` dans un brouillon par skin, ou l'inverse), rang inconnu, index non entier, couleur hors `#RRGGBB`, libellé vide → exception. | Ce sont des erreurs de programmation, à signaler tout de suite (§3 : jamais de mélange de clés). |
| R9 | Référence : dédoublonnage avant `Number`. | Dédoublonnage **après** conversion ; seules les chaînes décimales canoniques sont acceptées (`"105"`, pas `"1e2"` ni `"050"`). | La référence produisait `multi:105+105` pour `["105", 105]`. Elle est corrigée depuis (ee71e79, T01) et le test différentiel couvre désormais ces cas mixtes : plus aucun écart. |
| R10 | `pool` : tris et groupes non précisés. | Tris `az`, `za`, `skins` (champions aux skins les plus nombreux d'abord), `skin` (nom de skin, bases après), `rarity` (Transcendent → Standard, puis « Base skins », puis « Unknown rarity » s'il y en a). `group: 'champion'` est ignoré en `best` et avec le tri `rarity` ; le groupement appliqué est renvoyé (`grouping`). Ordre total : champion, puis `num`, puis clé. Les noms se comparent avec `Intl.Collator('en')`. | Conforme à T09 étape 5. Le tri par point de code reste réservé aux clés (D7) : pour l'affichage, l'ordre doit être lisible. |
| R11 | `norm` du prototype. | NFKD, accents retirés, minuscules, tout ce qui n'est ni lettre ni chiffre supprimé. Chaque mot de la requête doit apparaître (ET). Le texte cherché contient le champion, le skin (en `best` : le skin affiché), le libellé de rareté et les noms de famille. | « K/DA » → `kda`, « Kai'Sa » → `kaisa`, « La Ilusión » → `lailusion`, « mythic » trouve les 173 Mythic plus « Mythic Cassiopeia » (Standard, par son nom). |
| R12 | `reset` non défini. | Rangs par défaut, toutes les cartes en réserve, aucun choix de skin. Le périmètre et le titre sont gardés. | C'est « repartir de zéro » ; T11 l'enveloppe d'une confirmation et d'Undo. |
| R13 | Libellé de rang libre. | Espaces réduits, 32 graphèmes au plus (`Intl.Segmenter` : un emoji composé n'est jamais coupé). Nouveau rang : première lettre libre de S, A, B…, puis « Tier N ». Les ids `tN` ne sont jamais réutilisés. | Les ids restent stables pour dnd-kit et le retour du focus (design.md, « À reprendre en React »). |

Les entrées `CLAUDE.md`, le prototype (`prototype/App.dc.html`) et les maquettes canvas manquent toujours (gaps G01). Ce ticket n'a pas d'interface. Les méthodes du prototype ont été portées depuis le contrat exécutable T01 (`scripts/rules-examples.mjs`) et les besoins de T08 à T11.

## Vérification (27/11/2026)

- **Fixture T01 recalculée sur le catalogue T05 + T06** (promesse de regles §0) : les 15 exemples donnent la même clé et les mêmes nombres de cartes, champions et bases ; totaux et comptes par rareté identiques. **Aucun écart**, donc rien à ajouter à `reports/gaps.md`.
- **Test différentiel contre la référence** : `eligibleKeys` et `draftKey` sont identiques à `scripts/rules-examples.mjs` sur 390 sélections (`full`, `best`, chacun des 173 champions, 40 champions ensemble, chacune des 202 familles, toutes ensemble, chaque rareté, toutes ensemble, et deux doublons mixtes chaîne / nombre). `DRAFT_KEY_RE` a la même source.
- **Contrôles du §9 portés** : 1–10, 12–16, 18, 21, 22. Les contrôles 11, 17, 19 et 20 portent sur la construction du catalogue et restent dans `pnpm catalog:validate` et `catalog:check-families`.
- **Scénarios du ticket** : Swain + Fizz = 11 + 14 = 25 cartes, bases 50000 et 105000 ; [a,b,c,d] → `place(a, 2)` = [b,c,a,d] ; clé en double retirée et signalée (`duplicates`).
- **Scénarios aval déjà couverts** : Swain en S1 reste en S1 après Crystal Rose (T10) ; retirer Fizz ouvre `single:50` avec les cartes Swain classées (T09) ; supprimer S à 3 cartes les rend à la réserve (T08) ; une recherche « Fizz » ne touche ni les rangs ni le brouillon (T09) ; tri Rarity : 3, 5, 7, 173, 129, 1 006, 19, 625, puis 173 bases (T09).
- `pnpm test` : 254 tests verts, dont 153 pour le domaine ; couverture `src/domain` : 99,75 % instructions, 97,71 % branches, 100 % fonctions, 100 % lignes (seuil 90 %).
- `pnpm check` (lint, typecheck, test, catalog:validate, catalog:check-families, build, 64 E2E) : vert.

## Pour les tickets suivants

- **T08** : `place(draft, key, tierId, finalIndex)` correspond à `arrayMove`. Dépôt en réserve = `unrank`. `deleteTier(...).freed.length` donne « N cards will return to Unranked » ; Undo = garder le brouillon précédent (immuable).
- **T09** : `scopeStats` pour le compteur, `pool(draft, catalog, { search, sort, group })` pour la réserve (`unranked === 0` → « All ranked », `matched === 0` → « No matching results »), `carryOver` pour le brouillon voisin. `src/home/modes.ts` peut importer `ModeId` et `MODE_TITLES` depuis `src/domain`, pour n'avoir qu'une source.
- **T10** : `chooseSkin` (la base supprime l'entrée) et `resolveCard` (skin affiché, `chosen`).
- **T11** : au chargement, `parseDraftKey` → `tryCanonicalize` → `dedupe`, puis `resolveCard(...).available === false` pour « Unavailable entry ». `Draft.schemaVersion = 1`, `catalogVersion = catalog.version`.
