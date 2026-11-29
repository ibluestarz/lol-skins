# Tâches — ordre d'exécution

Statuts : `À faire` · `En cours` · `Fait (vérifié)`. Une tâche ne passe à « Fait » que si son livrable existe et a passé la vérification du ticket. Créer un ticket ne vaut ni déploiement ni audit Riot.

| Ordre | ID | Titre | Dépend de | Statut | Note |
|---|---|---|---|---|---|
| 1 | [T01](done/T01-cadrage-modes.md) | Cadrer les six modes, le périmètre PC live et les règles d'identité | — | Fait (vérifié) | Contrat : `docs/regles.md` ; fixture `reports/rules-examples.json` |
| 2 | [T02](done/T02-sources-politique.md) | Vérifier les sources, la politique de publication et les visuels | T01 | Fait (vérifié) | `docs/policy.md` (2 mentions, non enregistré) ; `reports/gaps.md` G01–G11 ; `node scripts/probe-sources.ts` |
| 2 | [T03](done/T03-depot-ci.md) | Initialiser le dépôt, les scripts, la CI et la prévisualisation | T01 | Fait (vérifié) | `pnpm check` ; CI `.github/workflows/ci.yml` ; `wrangler.jsonc` (staging, production) |
| 3 | [T04](done/T04-accueil-themes.md) | Accueil à six choix et thèmes Light/Dark | T01, T02 | Fait (vérifié) | react-router, `src/ui/tokens.css`, `src/theme/` ; E2E `home.spec.ts` + `theme.spec.ts` ; maquettes canvas encore absentes |
| 3 | [T05](done/T05-catalogue-ddragon.md) | Générer champions, skins, images et manifeste depuis Data Dragon | T02, T03 | Fait (vérifié) | `docs/catalogue.md` ; `public/catalog/16.23.1/` (173 champions, 2 140 entrées) ; `pnpm catalog:sync` / `catalog:validate` |
| 4 | [T06](done/T06-familles.md) | Normaliser les familles, agréger les variantes, seuil | T05 | Fait (vérifié) | `docs/familles-cibles.md` ; `scripts/family-map.json` (202 familles, 107 proposées = 107 cibles) ; schéma 2 ; `pnpm catalog:check-families` |
| 5 | [T07](done/T07-modele-etat.md) | Modèle d'état, cinq périmètres, invariants | T03, T05, T06 | Fait (vérifié) | `src/domain/` (scope, ranking, search) ; 15 exemples T01 rejoués et 390 sélections identiques à la référence ; couverture domaine ≥ 90 % imposée par `pnpm test` |
| 6 | [T08](done/T08-tableau-deplacements.md) | Tableau, édition des rangs, trois modes de déplacement | T04, T07 | Fait (vérifié) | `src/editor/` (dnd-kit souris/tactile/clavier, MoveDialog, TierMenu, Undo) ; `/edit/full` et `/edit/best` ; E2E `editor.spec.ts` (E5) ; test sur appareils réels à faire |
| 6 | [T09](done/T09-modes-selecteurs.md) | Relier les six modes, la réserve et les sélecteurs | T04, T07 | Fait (vérifié) | `/select/:mode`, `/edit/:mode/:scope` (alias, URL canonique) ; `src/selector/`, ScopeBar, PoolToolbar ; tri et filtre Rarity ; E2E `selector.spec.ts` (E3, E4, E9) |
| 7 | [T10](done/T10-selecteur-skin.md) | Sélecteur du meilleur skin, en réserve et dans un rang | T08, T09 | Fait (vérifié) | `SkinPicker` (galerie 1120 px, panneau bas sous 700 px), toast « Position unchanged » avec Undo ; E2E `skin-picker.spec.ts` (E1) |
| 8 | [T11](done/T11-persistance.md) | Sauvegarder, restaurer, annuler et migrer | T07–T10 | Fait (vérifié) | `league-of-skins:v1` (`src/data/storage.ts`), `src/domain/migrate.ts`, Undo/Reset, état de sauvegarde ; E2E `persistence.spec.ts` (E1, E6, E7). Interface alignée sur `design/claude/LEAGUE OF SKINS.html` (`src/ui/los.css`, écarts dans design.md) |
| 9 | [T12](done/T12-performance.md) | Optimiser catalogue complet, images, tableau très rempli | T08–T11 | Fait (vérifié) | `reports/perf.md` (`pnpm perf`, `pnpm perf:lighthouse`) ; catalogue à empreinte `immutable` ; glisser 152 ms desktop, 24 ms mobile ×4 ; accueil interactif à 2,4 s en 3G rapide |
| 10 | [T13](done/T13-recette.md) | Recette fonctionnelle, visuelle et accessible | T10–T12 | Fait (vérifié) | E1–E13 en E2E, axe (23 vues × 2 thèmes), régression visuelle des 22 vues du canvas, WebKit `@smoke`, `pnpm recette:visual` (`reports/recette-visuelle.md`) ; 7 écarts corrigés ; appareils réels à faire avant T15 (`docs/recette.md` §2.2) |
| 11 | [T14](done/T14-automatisation-catalogue.md) | Détection de patch, validation, publication, reprise | T05, T06, T13 | Fait (vérifié) | `.github/workflows/catalog.yml` (6 h) ; production `lol-skins` par push sur main ; staging `wrangler dev` ; `pnpm catalog:rehearsal` 9/9 (`reports/catalog-rehearsal.md`) ; tests sur catalogue figé `tests/fixtures/` ; rejeu GitHub à faire (T15) |
| 12 | [T15](T15-riot-livraison.md) | Enregistrement Riot, mentions, livraison, suivi | T02, T14 | À faire | Responsable : Tristan |
| 13 | [T16](done/T16-export-image.md) | Exporter une tier list en image (PNG, PDF, copie, partage) | T08, T09, T15 | Fait (vérifié) | `src/export/` ; bouton « Export » de l'éditeur ; `export.spec.ts` |
| 14 | [T17](done/T17-genre-select-all-titre.md) | Filtre par genre, « Select all » des Skin Lines, titre de l'image exportée | T09, T16 | Fait (vérifié) | `src/catalog/genders.ts` ; `filters.spec.ts` |
| 15 | [T18](done/T18-defilement-paliers-annee.md) | Défilement au doigt, paliers Immortalized Legend, année des rééditions | T05, T08, T10 | Fait (vérifié) | Appui long 500 ms ; D3 révisée (2 145 entrées) ; pastille d'année ; « Reset skins » (Best) |

Chemin critique : T01 → T03 → T05 → T06 → T07 → T08/T09 → T10 → T11 → T12 → T13 → T14 → T15.
