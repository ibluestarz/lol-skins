# Recette visuelle — maquette et application (T13)

Date : 28/11/2026 · Version : catalogue 16.23.1, commit T13 · Testeur : Claude (Playwright, Chromium)

## Méthode

- `pnpm recette:visual` (config `playwright.recette.config.ts`, spec `tests/recette/mockup.spec.ts`) dépaquette les 24 vues du canvas `design/claude/LEAGUE OF SKINS.html`. Il capture chaque vue, rejoue le même état dans l'application avec les **vraies** illustrations Data Dragon, puis écrit une planche côte à côte dans `reports/recette-visuelle/` (non versionnée, régénérable). Les états viennent de `tests/e2e/support/views.ts` : brouillons construits avec le domaine, puis injectés dans le stockage.
- Chaque planche a été relue à l'œil, vue par vue. Les écarts trouvés sont corrigés ou acceptés ci-dessous.
- Régression : `tests/e2e/visual.spec.ts` capture les mêmes 23 états (la vue 23 ajoutée en T14) avec les illustrations bouchonnées (dégradé fixe) et les compare aux références versionnées de `tests/e2e/__screenshots__/` (tolérance de 1 % des pixels). Elles tournent dans `pnpm e2e` à chaque CI.

## Verdict par vue

| # | Vue du canvas | Verdict | Remarque |
|---|---|---|---|
| 0 | Prototype interactif | — | Comportements : rejoués par les tests E2E (docs/recette.md §1) |
| 1 | Home, desktop, dark | Conforme | Écarts déjà acceptés : pastille « Patch 16.23 », texte du bandeau Skin Rarity descendu (design.md) |
| 2 | Home — light | Conforme | Idem |
| 3 | Tier list with skins ranked | Conforme | Gemmes de rareté officielles (la maquette a des images cassées, accepté) |
| 4 | Swain skin gallery open | Conforme | Pied de page : mentions exactes de docs/policy.md (accepté) |
| 5 | Skin Rarity selector — Mythic | **Corrigé** | « 1,006 skins » → « 1006 skins » : la maquette n'a aucun séparateur de milliers, l'application en mettait dans 4 textes sur 10 |
| 6 | Swain + Fizz, skin replaced | Conforme | Le toast dit « S, 1 of 4 » (4 cartes en S) ; la maquette dit « 1 of 2 », incohérent avec son propre tableau |
| 7 | Skin Lines selector | Conforme (données) | Legacy compte 141 champions dans le catalogue publié (T06) et 65 dans le catalogue importé de la maquette ; tri « la plus large d'abord » identique |
| 8 | Skin Lines editor, badges | Conforme | |
| 9 | Selected Champions, « fizz » | **Corrigé** ×2 | Pastilles « Swain, Fizz » → « Fizz, Swain » (ordre du titre et de la maquette). Deux boutons ✕ dans la recherche (bouton natif du navigateur + celui de la maquette) → un seul |
| 10 | Full, sorted by rarity | Conforme | |
| 11 | Home, mobile, light | Conforme | |
| 12 | Mobile — champion selector | Conforme | |
| 13 | Mobile — editor | Conforme | |
| 14 | Mobile — skin picker sheet | **Écart accepté** | La maquette garde l'aperçu sur 360 px et serre la grille (noms coupés mot par mot). L'application suit design.md et T10 : panneau bas, deux colonnes, sans aperçu |
| 15 | Mobile — Move to… sheet | Conforme | La maquette montre le rang A déjà choisi (position 1 of 6), l'application l'ouverture (S, 2 of 4) : même gabarit |
| 16 | State — loading | **Écart accepté** | « Loading the skin catalog… » à la place de « 0 / 173 ranked » : le total n'est pas connu avant le catalogue |
| 17 | State — image unavailable | Conforme | |
| 18 | State — catalog unavailable | Conforme | |
| 19 | State — Unranked empty | Conforme | |
| 20 | State — search with no results | Conforme | La maquette cherche « Teemo » et trouve… Teemo (1 résultat) ; l'état vide est rejoué avec une recherche sans résultat |
| 21 | State — draft restored | Conforme | |
| 22 | State — local save failed | Conforme | |
| 23 | State — skin line source unavailable | Conforme (T14) | Bandeau identique à la maquette (texte, place sous la note des gammes, liste toujours utilisable), affiché quand la synchro a publié avec la dernière table vérifiée (`familiesCoverage.namesVerified: false`). Autres écarts : ceux déjà acceptés en vue 7 (comptes réels, pastille, pied de page) |

## Écarts trouvés par les autres passes de T13

| Passe | Écart | Correction |
|---|---|---|
| axe (thème clair) | « Current choice » de la galerie : 4,37:1 (texte de 11 px) | Cyan assombri pour ce seul texte : #006B6F, 5,5:1 (design.md) |
| axe (les deux thèmes) | « Move to… » : nom accessible « S 0 cards », texte visible « S0 cards » (WCAG 2.5.3) | Nom tiré du texte visible, espace réel entre l'étiquette et le compteur, rendu identique |
| WebKit (iPhone 13) | Le retour du focus sur la carte après « Move to… » arrivait une image plus tard et pouvait voler la recherche que l'on commençait à taper | Le retour du focus cède à un champ de saisie pris entre-temps (`Editor.tsx`, `focusLater`) |
| E12 (recette) | Ouvrir une sélection inédite depuis le sélecteur partait d'un brouillon vide, alors que le prototype (`openEditor`) et l'hypothèse 1 de CLAUDE.md reprennent rangs et placements communs de la dernière sélection du mode | Report dans `draftStore.ensure`, toast du prototype « New selection: your tiers and shared placements were carried over. » |
