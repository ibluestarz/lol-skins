# T11 — Sauvegarder, restaurer, annuler et migrer les brouillons

**Dépend de :** T07–T10 · **Statut :** À faire

## Objectif
Ne jamais perdre le travail d'un joueur et l'informer quand la sauvegarde échoue.

## Périmètre
`data/storage.ts`, `domain/migrate.ts`, pile Undo, Reset, état de sauvegarde dans le header.

## Entrées
Clé `league-of-skins:v1` du prototype : `{ v, theme, drafts, lastScope, savedAt }`.

> Note de T04 : le thème est déjà stocké seul sous `league-of-skins:theme` (`"light"` ou `"dark"`), lu par le script inline d'`index.html` avant le premier rendu (`src/theme/resolve.ts`). Si T11 le range dans `v1`, il faut migrer cette clé **et** mettre à jour le script inline, sinon le flash revient.

## Sorties
Module de stockage, migrations, tests.

## Étapes
1. Écriture débouncée à 300 ms après chaque changement validé. `try/catch` → état « Not saved — browser storage is unavailable. Keep this tab open. »
2. Restauration au chargement : toast « Draft restored — N cards ranked » à la première ouverture.
3. Undo : 30 états par brouillon (déplacement, changement de skin, rang, reset).
4. Reset : dialogue de confirmation, puis action annulable.
5. Migration : `schemaVersion` et `catalogVersion`. Les clés disparues deviennent « Unavailable entry ». Les nouvelles clés arrivent en réserve. Un brouillon neuf n'a aucun classement imposé.

## Scénarios
- Étant donné un classement, quand je ferme le navigateur puis le rouvre, alors le brouillon et le thème sont là.
- Étant donné `setItem` qui lève une exception, alors l'état d'erreur s'affiche et le travail reste en mémoire.
- Étant donné un brouillon v1 et le catalogue v2 d'E7, alors positions et choix sont conservés.

## Vérification
Playwright E1 (rechargement), E6 (stockage) et E7.

## Définition de terminé
Rechargement, changement de mode et changement de patch testés.
