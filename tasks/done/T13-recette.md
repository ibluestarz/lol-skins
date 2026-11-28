# T13 — Recette fonctionnelle, visuelle et accessible

**Dépend de :** T10–T12 · **Statut :** À faire

## Objectif
Prouver le produit avant l'automatisation et la mise en ligne.

## Entrées
`docs/recette.md` : E1 à E10, recette manuelle, journal.

## Étapes
1. Automatiser E1 à E9 dans Playwright (E10 relève de T14).
2. Ajouter axe-core sur chaque vue, dans les deux thèmes.
3. Faire les captures de référence 1440 et 360 pour chaque état du canvas, puis la régression visuelle.
4. Recette manuelle : VoiceOver iOS, NVDA, clavier seul, Safari iOS, Android Chrome.
5. Corriger les écarts, puis compléter le journal.

## Scénarios
Ceux de `docs/recette.md` §1. La correspondance avec les tests existants et ce qui reste à écrire sont dans `docs/recette.md` (« Correspondance avec les tests existants »).

> Note du 28/11 (après T11 et l'alignement sur la maquette) : restent à automatiser E2, E8 (parcours complet), E12, et pour E7 le skin **renommé** qui garde sa place. Les captures de référence de l'étape 3 peuvent partir de `design/claude/LEAGUE OF SKINS.html` (24 vues).

## Vérification
`pnpm e2e` vert en CI, aucune violation axe sérieuse ou critique, journal signé.

## Définition de terminé
Tests automatiques et parcours manuels consignés, écarts corrigés ou acceptés par écrit.
