# T13 — Recette fonctionnelle, visuelle et accessible

**Dépend de :** T10–T12 · **Statut :** Fait (vérifié)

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

## Livré (28/11/2026)

| Élément | Contenu |
|---|---|
| `tests/e2e/support/` | Outils partagés (sélecteurs, actions, audit axe) qui remplacent 5 copies ; fixture qui bouchonne les illustrations distantes (CI sans réseau, captures stables) ; catalogues de test (`catalog.ts`) ; 22 vues du canvas rejouées (`views.ts`, brouillons construits avec le domaine) |
| Scénarios | `journeys.spec.ts` (E1 enchaîné, E2, E8), `mini-catalog.spec.ts` (E9), compléments E4, E6, E7 et E12 ; titres renumérotés selon `docs/recette.md` |
| `a11y.spec.ts` | axe sur 23 vues et états (dialogues, toasts, erreurs, chargement), deux thèmes, deux tailles |
| `visual.spec.ts` | Régression visuelle des 22 vues du canvas ; références dans `tests/e2e/__screenshots__/` |
| `aria.spec.ts` | Arbre d'accessibilité figé du tableau, de « Move to… », de la galerie et de l'accueil |
| Projet `webkit-mobile` | Parcours `@smoke` sur le moteur de Safari (iPhone 13), installé en CI |
| `pnpm recette:visual` | Planches maquette / application, vue par vue (hors CI : vraies illustrations) ; verdicts dans `reports/recette-visuelle.md` |
| CI | WebKit installé (clé de cache par navigateurs), rapport et écarts visuels en artefact, entrée `update-snapshots` pour régénérer les références sur l'image de la CI |
| Corrections | Voir « Écarts corrigés » |

## Écarts corrigés

1. **Report des rangs à la première ouverture d'une sélection** (E12) : le prototype (`openEditor`) et l'hypothèse 1 de CLAUDE.md reprennent les rangs et les placements communs de la dernière sélection du mode. L'application ne le faisait qu'au retrait d'une pastille. Le report est maintenant dans `draftStore.ensure`, sans jamais écraser un brouillon existant, avec le toast du prototype.
2. **Contraste** de « Current choice » en thème clair : 4,37:1, passé à 5,5:1.
3. **Nom accessible des rangs** dans « Move to… » (WCAG 2.5.3) : il est tiré du texte visible.
4. **Focus volé** (WebKit) : le retour différé du focus sur la carte cède maintenant à un champ de saisie pris entre-temps.
5. **Double bouton d'effacement** dans les recherches : le bouton natif est masqué, celui de la maquette reste.
6. **Ordre des pastilles** Selected Champions : par nom, comme le titre et la maquette.
7. **Séparateurs de milliers** : retirés partout (« 1006 skins »), comme la maquette et le reste de l'interface.

Écarts acceptés : 3 visuels (design.md, « Mise en œuvre »).

## Remise en question du ticket et décisions

- **Captures « de référence » :** comparer l'application à la maquette pixel par pixel ne dit rien, car les illustrations diffèrent. Le travail est donc en deux couches : une relecture vue par vue contre la maquette (planches, verdicts écrits), et une régression automatique de l'application contre ses propres références, illustrations bouchonnées.
- **Recette manuelle :** les passes sur appareils réels (VoiceOver iOS, NVDA, Safari iOS, Android Chrome) ne peuvent pas être faites par un agent. Elles sont remplacées en CI par des relais (WebKit, arbre d'accessibilité, axe, clavier), et **acceptées par écrit comme reste à faire avant T15** (`docs/recette.md` §2.2, décision de Tristan du 28/11). Elles ne bloquent pas T14.
- **Hors périmètre, renvoyé à T14 :** E10, le bandeau des gammes en 503 (E6, vue 23 du canvas) et « une synchro invalide laisse v2 servie » (E7).

## Vérification faite

- `CI=1 pnpm check` vert : lint, typecheck, 338 tests unitaires, catalogue, build, 284 E2E (desktop-1440, mobile-360, webkit-mobile ; 34 ignorés à dessein : vues d'une autre taille, arbre ARIA unique).
- Scénarios nouveaux ou modifiés répétés 3 fois (`--repeat-each=3`, 246/246), régression visuelle 3 fois (66/66), parcours WebKit sensibles 10 fois.
- axe : 0 violation sérieuse ou critique.

## Pour les tickets suivants

- **T14 :** E10 ; bandeau de repli des gammes (vue 23 du canvas) ; synchro invalide (E7). `tests/e2e/support/catalog.ts` (`serveCatalog`) sert déjà un catalogue de test.
- **Après un changement visuel voulu :** `pnpm e2e visual aria --update-snapshots`, relire les images, puis versionner. Si la CI rend autrement que la machine locale, lancer le workflow CI à la main avec `update-snapshots` et versionner l'artefact `e2e-references`.
- **T15 :** passes sur appareils réels de `docs/recette.md` §2.2, puis signer le journal.
