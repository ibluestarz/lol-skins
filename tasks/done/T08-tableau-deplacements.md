# T08 — Tableau, édition des rangs et trois modes de déplacement

**Dépend de :** T04, T07 · **Statut :** Fait (vérifié)

## Objectif
Déplacer et réordonner les cartes à la souris, au tactile et au clavier. Ajouter, renommer, recolorer, monter, descendre ou supprimer un rang.

## Périmètre
`TierBoard`, `TierRow`, `Card`, `Pool` (zone de dépôt), `MoveDialog`, `TierMenu`, `Toast`. dnd-kit.

## Entrées
Vues Editor-Best, Mobile-Editor et Mobile-Move du canvas. `domain/ranking.ts`.

## Sorties
Composants, tests Playwright souris, tactile et clavier.

## Étapes
1. dnd-kit : `PointerSensor` avec seuil de 6 px (le clic reste un clic), `TouchSensor` avec délai de 200 ms et tolérance de 8 px (le défilement tactile reste normal), `KeyboardSensor`.
2. Emplacement fantôme pointillé cyan, de la taille d'une carte, inséré à la position exacte de dépôt. Rebond cyan de 420 ms sur la carte déposée. Défilement automatique près des bords, dépôt vers la réserve.
2 bis. Cartes de 96 × 120 (66 × 84 sur mobile) : loading screen cadré sur le visage, nom sur deux lignes, icône de rareté du client en bas à gauche (masque pour les bases). Étiquette de rang colorée, lettre de 40 px, fond de rang calme (`--well`).
3. MoveDialog : choix du rang, position (première, −, +, dernière), retour en réserve. Dialogue nommé, Échap, retour du focus, annonce.
4. TierMenu : renommer, 8 couleurs, monter et descendre, supprimer. Si le rang est rempli : « N cards will return to Unranked », puis toast avec Undo.
5. Le tri de la réserve ne touche jamais les rangs.

## Scénarios
- Étant donné une carte en réserve, quand je clique sans bouger, alors l'action principale s'ouvre ; quand je glisse de 10 px, alors le glisser commence.
- Étant donné un téléphone, quand je fais défiler la page par-dessus des cartes, alors aucun glisser ne démarre.
- Étant donné un rang D hors écran, quand j'utilise Move to… → D → dernière position, alors la carte y va et l'annonce le dit.
- Étant donné le rang S contenant 3 cartes, quand je le supprime et confirme, alors les 3 cartes retournent en réserve et Undo les remet.

## Vérification
Playwright E5 et scénarios ci-dessus sur `desktop-1440` et `mobile-360`. Test manuel sur iOS Safari et Android Chrome.

## Définition de terminé
Souris, tactile et clavier déplacent et réordonnent les cartes. L'édition des rangs est complète.

---

## Livré (27/11/2026)

| Fichier | Contenu |
|---|---|
| `src/editor/Editor.tsx` + `Editor.css` | Éditeur : en-tête (titre, « N skins · M champions », progression), `DndContext` (capteurs, collisions, aperçu pendant le glisser, `DragOverlay`, annonces), tableau, « Add tier », réserve, MoveDialog, TierMenu, toasts. Toute modification passe par le domaine (`place`, `unrank`, `addTier`, `renameTier`, `recolorTier`, `moveTier`, `deleteTier`, `restoreTier`). |
| `src/editor/EditorPage.tsx` + `.css` | Route `/edit/full` et `/edit/best`, chargée à la demande (`lazy`) : catalogue via `use()` + Suspense (squelette de même géométrie), erreur claire avec « Retry ». |
| `src/editor/TierRow.tsx`, `Card.tsx` (+ `Card.css`), `Pool.tsx`, `RarityIcon.tsx` | Rang (étiquette colorée, lettre de 40 px en encre #0A1428, fond `--well`, bouton ⋮ de 48 px, état vide) ; carte 96 × 120 / 66 × 84 (loading screen `50% 12%`, nom sur deux lignes, sous-titre, gemme 20/15 px, survol, fantôme, rebond) ; réserve (barre collante, compteur, grille, « Show more » par 48, « All ranked », bandeau « Drop to return to Unranked »). |
| `src/editor/MoveDialog.tsx` + `.css`, `TierMenu.tsx` + `.css` | « Move to… » (rangs en radios avec compteurs, « Back to Unranked », position First / − / « n of N » / + / Last) ; TierMenu (nom en direct, 8 couleurs en radios, Move up / Move down, Delete avec confirmation « N cards will return to Unranked »). |
| `src/editor/dnd.ts`, `cardText.ts` (+ `dnd.test.ts`) | Logique pure, sans DOM : ids dnd-kit, `previewOver` / `commitDrop` sur `place` / `unrank`, positions (« S, 2 of 5 »), textes et nom accessible des cartes. Vérifiés aussi par `tsconfig.node.json`, mesurés par la couverture. |
| `src/editor/draftStore.ts` | Brouillons de la session en mémoire, indexés par `draftKey` (`useSyncExternalStore`) : revenir à l'accueil puis rouvrir le mode retrouve le brouillon. T11 branchera le stockage derrière `useDraft`. |
| `src/data/catalog.ts` | `current.json` puis catalogue versionné, validés par `ManifestSchema` / `CatalogSchema` ; promesse stable (rejet compris) et `retryCatalog()`. |
| `src/components/Dialog.tsx` + `.css` | Dialogue natif (`showModal`) réutilisable (T10) : piège du focus, Échap, clic sur le fond, `data-autofocus`, entrée et sortie animées en CSS (`@starting-style`, `allow-discrete`), panneau bas sous 700 px. |
| `src/ui/motion.ts` | `useReducedMotion`, `scrollBehavior`, `withViewTransition` (rangs qui glissent à leur place ; promesse résolue après la mise à jour du DOM, pour le focus). |
| `src/assets/rarity/*.png` | Gemmes officielles CommunityDragon 16.23 (`rarity-gem-icons`), 48 px de haut. |
| `src/domain/model.ts`, `ranking.ts` | Ajouts : `TIER_COLORS` (8), `TIER_INK`, `restoreTier` ; `addTier` parcourt les 8 couleurs. |
| `tests/e2e/editor.spec.ts` | E5 : 17 scénarios sur 2 projets, soit 28 exécutions (les tests souris et tactile ne tournent que sur leur projet). |
| Dépendances | `@dnd-kit/core` 6.3.1, `@dnd-kit/sortable` 10.0.0, `@dnd-kit/utilities` 3.2.2 (versions exactes, pairs React ≥ 16.8). |

## Remise en question du ticket et décisions

| # | Ticket ou design | Décision | Raison |
|---|---|---|---|
| C1 | `PointerSensor` 6 px + `TouchSensor` 200 ms | **`MouseSensor`** (6 px) + `TouchSensor` (200 ms, 8 px) + `KeyboardSensor`. Cartes en `touch-action: manipulation`. | `PointerSensor` reçoit aussi les pointeurs tactiles : au-delà de 6 px, il lancerait le glisser avant le délai de 200 ms et casserait le défilement (scénario 2). Testé : un balayage qui part d'une carte fait défiler la page sans glisser. |
| C2 | KeyboardSensor et « le clic ouvre l'action » sur la même carte | Un seul `<button>` par carte. Clic, tap ou **Entrée** : action principale (MoveDialog). **Espace** soulève la carte, les flèches la déplacent, Espace ou Entrée la déposent, Échap annule. Le `keyup` d'Espace est neutralisé, et le clic qui suit un dépôt est ignoré pendant 250 ms. | Un arrêt de tabulation par carte au lieu de deux (une poignée séparée doublerait les 2 140 arrêts du mode Full), et aucune activation en double. |
| C3 | design.md : « barre d'insertion 3 px » contre emplacement fantôme | Fantôme pointillé cyan de la taille d'une carte, à l'index exact. La carte suit le pointeur dans un `DragOverlay` (soulevée, inclinée) puis revient à sa place en 220 ms ; le rebond de 420 ms part ensuite. | Le ticket et la section « Mises en page » de design.md décrivent le fantôme. Lancé plus tôt, le rebond serait caché sous la carte flottante. |
| C4 | Carte 66 × 84 (ticket) contre 64 × 80 (design) ; étiquette de 76 ou 80 px | 96 × 120 / **66 × 84**, étiquette de **76 px** / 46 px, ⋮ de 48 px. L'éditeur porte `--shell-max` à 92rem. | Le ticket fait foi. Résultat mesuré par l'E2E : 12 cartes par ligne à 1440 px (design.md : « environ 12 »), 3 à 360 px, sans défilement horizontal. |
| C5 | Undo de suppression = « garder le brouillon précédent » (note de T07) | `restoreTier(draft, tier, index, freed)` : le rang revient avec son id, son libellé et sa couleur, et seules les cartes libérées encore en réserve y retournent, dans leur ordre. Si l'id a été repris entre-temps, le rang reçoit un id neuf. | Le toast reste 8 s : restaurer l'instantané effacerait les déplacements faits entre-temps. La fonction est aussi testée dans la suite aléatoire des invariants de T07. |
| C6 | « 8 couleurs », non définies | `TIER_COLORS` : les 5 de design.md, puis rose #E6A3C8, menthe #8ED6B8, pierre #C9C1B1. Un test vérifie le contraste ≥ 4,5:1 de l'encre sur chacune. | Lettre de rang lisible quelle que soit la couleur choisie. |
| C7 | Icônes de rareté (`assets/rarity/`) | Les captures fournies (dans `dist/`, effacé à chaque build) étaient décalées d'un rang : `gem-legendary` = `gem-epic`, et `base-mask` était la gemme Mythic. Choix de Tristan : gemmes **officielles CommunityDragon 16.23** (`rarity-gem-icons/{rareté}.png`), redimensionnées à 48 px de haut, dans `src/assets/rarity/`. Masque des bases : SVG maison. Rare et Standard : pas d'icône. | Fichiers justes, nets en 2x, versionnés avec le code. Copies de visuels Riot : à confirmer avec la question Q1 de `docs/policy.md` (T15). |
| C8 | Étape 5 : tri de la réserve | T08 livre la réserve comme **zone de dépôt** (tri A→Z par `pool()`). Recherche, tri, filtre et groupement appartiennent à T09, qui les place dans l'emplacement `toolbar` de `Pool`. L'étape 5 tient par construction : la réserve est dérivée et jamais stockée, et y déposer une carte = `unrank` (sans ordre). Un test le vérifie pour les 5 tris. | Frontière nette avec T09. |
| C9 | Rien ne chargeait le catalogue ni ne tenait le brouillon | `src/data/catalog.ts` (chargement validé, Retry) et `draftStore.ts` (mémoire de session). | Le minimum pour un éditeur testable, sans empiéter sur T11 (stockage) ni T12 (préchargement). |
| C10 | Modes à périmètre | T08 ouvre l'éditeur pour `full` et `best`. Les modes à périmètre gardent la page d'attente jusqu'à ce que T09 décode `:scope` et passe une `Selection` à `<Editor>`. | Le codage du périmètre dans l'URL relève de T09. |
| C11 | Focus rendu « par dnd-kit » (design.md) | Focus rendu explicitement par l'id stable `data-card-key` (ou `data-tier-menu`), après la fermeture du dialogue ou la transition de vue. | Une carte déplacée vers un autre conteneur change de nœud DOM, et la restauration native du `<dialog>` peut viser un bouton supprimé. |
| C12 | Annonces | Région vivante de dnd-kit (prise, survol, dépôt, annulation, calculés par `commitDrop` sur l'aperçu) ; le toast `role=status` sert d'annonce pour Move to… et la suppression ; région `useAnnounce` pour les rangs. Aucune annonce en double. | Pas de message répété aux lecteurs d'écran. |

## Vérification (27/11/2026)

- `pnpm test` : 276 tests verts (14 de plus : `restoreTier`, palette, contraste, `dnd.ts`, `cardText.ts`). Couverture mesurée sur `src/domain` + `src/editor/dnd.ts` + `cardText.ts` : 99,8 % instructions, 96,6 % branches, 100 % fonctions et lignes (seuil 90 %).
- `tests/e2e/editor.spec.ts` (E5), sur `desktop-1440` et `mobile-360`, avec axe (WCAG 2.2 AA, aucun écart grave ou critique, dans les deux thèmes, tableau et TierMenu ouverts) :
  - **Souris** : un clic qui bouge de moins de 6 px ouvre Move to… ; Échap le ferme et rend le focus à la carte. Un glisser de 10 px lance la carte flottante, le fantôme de 96 px s'insère entre deux cartes, et le dépôt y place la carte avec le rebond, sans ouvrir le dialogue. Réordonner dans un rang ; retour en réserve (bandeau « Drop to return to Unranked »). Défilement automatique jusqu'aux rangs près du bord haut.
  - **Tactile** : un balayage parti d'une carte fait défiler la page, aucun glisser ne démarre ; un tap ouvre Move to… ; un appui de 320 ms puis un déplacement fait glisser la carte de S vers A.
  - **Clavier** : Espace, flèche droite, Espace réordonne et annonce « dropped in tier S, position 2 of 2 » ; flèche bas vers A, Échap annule (« Move cancelled »), puis Entrée dépose en A.
  - **Scénario D hors écran** : Entrée → D → First / Last (« 4 of 4 ») → la carte est dernière de D, avec le focus, visible, et le toast « … moved to D, 4 of 4 ».
  - **Scénario S à 3 cartes** : Delete → « 3 cards will return to Unranked » (focus sur « Keep tier ») → la réserve revient à 2 140, le focus va sur « Edit tier A » → Undo remet les 3 cartes dans l'ordre, le focus revient sur « Edit tier S ».
  - Renommer (en direct ; un nom vide n'est jamais enregistré), recolorer (menthe), descendre, ajouter un rang. Back to Unranked. Mode Best : 173 cartes, une par champion. Échec du catalogue (HTTP 503) : message, puis Retry rétablit l'éditeur.
  - **Mise en page** : 12 cartes de 96 × 120 par ligne à 1440 px ; 3 cartes de 66 × 84 à 360 px ; pas de défilement horizontal.
- `CI=1 pnpm check` (lint, typecheck, test, catalog:validate, catalog:check-families, build, E2E) : vert, sans reprise. 92 E2E passés ; 8 ignorés à dessein (souris sur mobile, tactile sur desktop, mise en page propre à l'autre projet). Les tests clavier ont aussi tourné 5 fois de suite (40/40).
- Correctif annexe, convenu avec la session T04 : `home.spec.ts` « desktop layout » mesurait les cartes pendant leur entrée décalée (`.reveal`). Avec la charge E2E ajoutée par T08, il échouait (écart de 1,9 à 2,3 px). Le test attend maintenant la fin des animations ; ses assertions sont inchangées.
- Revue visuelle (captures Playwright) en sombre et en clair, à 1440 et 360 px : tableau, glisser, fantôme, rebond, MoveDialog, TierMenu, confirmation, toasts.
- **Non fait ici** : test manuel sur iOS Safari et Android Chrome (appareils réels), qui reste à faire par Tristan. Points à surveiller : appui long de 200 ms sans menu contextuel (`-webkit-touch-callout: none`), et défilement natif par-dessus les cartes.

Les maquettes canvas, le prototype et `elem3nts-design/` manquent toujours : la référence visuelle reste `design/claude/design.md` (choix de Tristan).

## Pour les tickets suivants

- **T09** : rendre `<Editor catalog selection />` (exporté par `src/editor/Editor.tsx`) pour les modes à périmètre dans `EditRoute`, puis placer recherche, tri, filtre de rareté et « Group by champion » dans la prop `toolbar` de `Pool` (la barre est déjà collante). `Pool` affiche une liste à plat : rendre `view.groups` avec leurs en-têtes quand `grouping !== 'none'`.
- **T10** : l'action principale d'une carte passe par `onActivate(key)` dans `Editor` (aujourd'hui `openMove`). En mode `best`, ouvrir le SkinPicker. `Dialog` (`src/components/Dialog.tsx`) gère le panneau bas sous 700 px, et `describePosition` donne « S, 1 of 2 » pour le toast.
- **T11** : `useDraft` (`src/editor/draftStore.ts`) est le seul point d'écriture : y brancher l'écriture débouncée, la restauration et la pile Undo. L'Undo de suppression de rang (toast) utilise `restoreTier`.
- **T12** : précharger `loadCatalog()` depuis l'accueil, et virtualiser la réserve si « Show more » ne suffit pas (la pagination par 48 garde aujourd'hui le DOM léger).
