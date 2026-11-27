# T07 — Modèle d'état, cinq périmètres et invariants

**Dépend de :** T03, T05, T06 · **Statut :** À faire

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
