# T10 — Sélecteur du meilleur skin, en réserve et dans un rang

**Dépend de :** T08, T09 · **Statut :** Fait (vérifié)

## Objectif
En mode Best, choisir l'illustration d'un champion sans jamais changer sa place.

## Périmètre
`SkinPicker` : popover ancré, dialogue centré en repli, panneau bas sur mobile.

## Entrées
Vues Picker-Swain, After-Replace et Mobile-Picker. Méthode `choose()` du prototype.

## Sorties
Composant et tests.

> Note de T08 : l'action principale d'une carte (clic, tap, Entrée) passe par `onActivate(key)` dans `src/editor/Editor.tsx` et ouvre aujourd'hui MoveDialog. En mode `best`, elle doit ouvrir le SkinPicker. Réutiliser `Dialog` (`src/components/Dialog.tsx` : modal natif, panneau bas sous 700 px, `data-autofocus`) et `describePosition` (`src/editor/dnd.ts`) pour « S, 1 of 2 ». Le bouton « Move <champ> to… » peut appeler `openMove(key)`.

## Étapes
1. Ouverture au clic sur la carte : galerie centrée de 1120 px. Sous 700 px : panneau bas, grille à deux colonnes, sans aperçu.
2. À gauche, un grand aperçu du skin survolé ou ciblé (splash, nom, icône et nom de rareté, gammes, « Current choice »). À droite, une grille de cartes splash entièrement cliquables : base en premier (« <Champion> — Base skin »), puis les skins dans l'ordre de `num`, avec le nom complet et la rareté. Le choix actuel a un contour cyan et une coche.
3. Choix → `choice[champ]` (la base supprime l'entrée), fermeture, retour du focus sur la carte, toast « … Position unchanged: S, 1 of 2 » avec Undo.
4. Bouton « Move <champ> to… » dans le pied du sélecteur.

## Scénarios
- Étant donné Swain en S position 1, quand je choisis Crystal Rose, alors Swain est toujours en S position 1 et il existe une seule carte Swain.
- Étant donné Fizz jamais modifié, quand je le glisse directement en A, alors il affiche sa base.
- Étant donné le sélecteur ouvert, quand j'appuie sur Échap, alors il se ferme et le focus revient sur la carte.

## Vérification
Playwright E1.

## Définition de terminé
Changer le skin de Swain classé conserve exactement sa place.

---

## Livré (28/11/2026)

| Fichier | Contenu |
|---|---|
| `src/editor/SkinPicker.tsx` + `SkinPicker.css` | Galerie (sur `Dialog`) : en-tête « Choose a skin for Swain » et « 11 skins · Stays in S, 1 of 2 » ; aperçu à gauche (splash, gemme et rareté, nom, gammes, « Current choice » ou « Select to show this skin on the card ») ; grille de splashs entiers (1215/717) entièrement cliquables, base en premier, nom complet sur deux lignes, gemme et libellé de rareté, contour cyan et coche sur le choix actuel ; pied « Move <champion> to… » et « Cancel ». 1120 px centrés au-dessus de 700 px ; en dessous, panneau bas, deux colonnes, sans aperçu. Seule la grille défile. |
| `src/editor/skinPicker.ts` (+ test) | Modèle pur : `pickerOptions` (base puis ordre de `num`, libellé « <Champion> — Base skin », rareté, noms de gammes), `currentSkinId` (même repli que `resolveCard`), `choiceMessage` (texte du toast). Mesuré par la couverture (100 % des lignes). |
| `src/editor/Editor.tsx` | En mode `best`, l'action principale d'une carte (clic, tap, Entrée) ouvre le sélecteur ; `onChoose` passe par `chooseSkin` (D5 : même clé, même place), rebond cyan sur la carte, toast avec Undo, focus rendu à la carte. Le bouton « Move… » du pied passe la main à MoveDialog sans retour de focus intermédiaire. Consigne d'accessibilité et indication de l'en-tête adaptées au mode Best. |
| `tests/e2e/skin-picker.spec.ts` | E1 : 8 scénarios × 2 projets. |

## Remise en question du ticket et décisions

| # | Ticket ou design | Décision | Raison |
|---|---|---|---|
| C1 | « Popover ancré, dialogue centré en repli » (Périmètre, design.md Composants) contre « galerie centrée de 1120 px » (étape 1, design.md Mises en page) | **Dialogue modal centré** dès 700 px, **panneau bas** en dessous. Pas de popover ancré. | Une galerie de 1120 px avec aperçu ne peut pas s'ancrer sous une carte de 96 px. Le `<dialog>` natif (via `Dialog`) fournit le piège du focus, Échap et l'inertie du fond. |
| C2 | « Grille de cartes cliquables » | De vrais `<button>` dans une liste nommée « Swain skins », avec `aria-current` sur le choix actuel et un **tabindex mobile** (un seul arrêt de tabulation ; flèches, Début et Fin ; Haut et Bas sautent d'une ligne mesurée). Focus initial sur le choix actuel. | Avec des radios, les flèches *choisiraient*, et le sélecteur se fermerait à chaque flèche. |
| C3 | Aperçu « survolé ou ciblé » | L'aperçu suit le survol, sinon le focus, sinon le choix actuel. Il est `aria-hidden` : chaque option porte déjà nom, rareté et « Current choice » (texte masqué de la coche). | Aucune annonce en double. |
| C4 | Rechoisir le skin actuel | Ferme le sélecteur, sans écriture ni toast. | Pas de faux changement dans l'historique (T11). |
| C5 | Undo | Réapplique `chooseSkin(skin précédent)` au brouillon courant ; annonce « Swain back to Base skin. » et rend le focus à la carte. | Comme T08 C5 : les autres modifications faites pendant les 8 s du toast sont conservées. |
| C6 | Toast « … Position unchanged: S, 1 of 2 » | « Swain now shows Crystal Rose Swain · Position unchanged: S, 1 of 2 » (ou « Unranked »), id `skin`. Le toast (`role=status`) sert d'annonce. | Le texte du ticket, avec le skin nommé. |
| C7 | Retours visuels | Rebond cyan de 420 ms sur la carte du tableau (réutilisé de T08), fondu de l'illustration, fondu de l'aperçu à chaque skin ciblé, apparition élastique de la coche, survol (soulèvement, contour cyan, zoom de 4 %). Tout est coupé par `prefers-reduced-motion`. | design.md, « Mouvements ». |
| C8 | Images | `splash` Data Dragon en `loading="lazy"`, scintillement pendant le chargement, initiales si l'image manque. Pas de virtualisation (24 skins au plus par champion). | Même contrat que les cartes (T08). |
| C9 | « Move <champ> to… » | Ferme le sélecteur puis ouvre MoveDialog pour la même carte ; MoveDialog rend ensuite le focus à la carte. | Un seul retour du focus, au bon endroit. |

Les maquettes canvas (Picker-Swain, After-Replace, Mobile-Picker) et le prototype (`choose()`) manquent toujours (G01) : la référence visuelle reste `design/claude/design.md`.

## Vérification (28/11/2026)

- `pnpm test` : 314 tests verts (6 de plus pour `skinPicker.ts`). Couverture mesurée : 99,8 % instructions, 95,8 % branches, 100 % fonctions et lignes.
- `tests/e2e/skin-picker.spec.ts` (E1), sur `desktop-1440` et `mobile-360`, répété 3 fois (48/48) :
  - **Swain en S position 1** (S = Swain, Fizz), puis Crystal Rose : le sélecteur se ferme, le focus est sur la carte, dont le nom devient « Swain, Crystal Rose Swain, Epic, tier S, position 1 of 2 » ; **une seule carte Swain** ; S reste [Swain, Fizz] ; toast « … Position unchanged: S, 1 of 2 ». Rouvert : Crystal Rose porte `aria-current` et le focus. Undo : retour à la base, même place, focus sur la carte.
  - **Fizz jamais modifié**, glissé directement en A (souris sur desktop, appui long tactile sur mobile) : « Fizz, Base skin, tier A, position 1 of 1 ».
  - **Échap** : le sélecteur se ferme et le focus revient sur la carte (ouvert avec Entrée, focus initial sur la base).
  - Ordre : base, puis les 10 skins par `num` ; rareté lue (« Standard », « Mythic ») ; une seule coche ; un seul arrêt de tabulation ; flèches, Début, Fin, Bas. Sur desktop, l'aperçu suit le focus puis le survol (nom, gamme « Crystal Rose »).
  - Mise en page : 1120 px centrés, 3 colonnes et aperçu sur desktop ; sur 360 px, panneau bas pleine largeur collé en bas, 2 colonnes, sans aperçu ; splash au ratio 1215/717 ; pas de défilement horizontal.
  - « Move Swain to… » → MoveDialog → B : Swain en B, focus sur la carte.
  - axe (WCAG 2.2 AA, aucun écart grave ou critique), sélecteur ouvert, thèmes sombre et clair.
- `CI=1 pnpm check` (lint, typecheck, test, catalog:validate, catalog:check-families, build, E2E) : vert, sans reprise. 128 E2E passés, 8 ignorés à dessein (les mêmes qu'en T09).
- Revue visuelle (captures Playwright) en sombre et en clair, à 1440 et 360 px : ouverture, survol, choix actuel, toast et carte mise à jour.

## Pour les tickets suivants

- **T11** : `choice` passe par `useDraft`, comme les rangs ; il sera sauvegardé avec le reste. L'Undo du toast (`chooseSkin` avec le skin précédent) pourra rejoindre la pile d'annulation.
- **T12** : les splashs pèsent de 150 à 300 kB. Le sélecteur les charge à la demande ; envisager une variante plus légère (vignettes CommunityDragon) si la politique d'usage des visuels le permet (`docs/policy.md` Q1).
- **T13** : E1 est dans `tests/e2e/skin-picker.spec.ts`. À vérifier à la main : VoiceOver et TalkBack sur la grille (`aria-current`, tabindex mobile), et le panneau bas sur iOS Safari (`88dvh`, zone sûre du pied).

## Alignement sur la maquette (28/11/2026)

Les vues « Skin picker open — Swain », « After ranking and replacing Swain's skin » et « Mobile — skin picker sheet » existent maintenant (`design/claude/LEAGUE OF SKINS.html`). Le sélecteur les suit :

- Dialogue centré de 1120 px confirmé (la maquette n'a pas de popover ancré). En-tête « Choose a skin for Swain » et « 11 skins, base skin first · Current: Base skin ». Aperçu à gauche (masqué sous 1100 px). Grille de deux colonnes. Pied : « In tier S · changing the skin keeps its place. » et « Move Swain to… ».
- Chaque option garde `aria-current` (et non `aria-pressed` du prototype : choisir n'est pas une bascule), un seul arrêt de tabulation, la navigation aux flèches et le texte masqué « Current choice ». Le contour cyan de la maquette est porté par `[aria-current]`.
- L'aperçu ne cite que les gammes proposées, hors Legacy (prototype).
- Toast : « Swain now shows Crystal Rose Swain. Position unchanged: S, 1 of 2. » avec Undo.
- Ajustement des tests E2E (`skin-picker.spec.ts`) : 16/16.
