# T18 — Défilement au doigt, paliers Immortalized Legend, année des rééditions

**Dépend de :** T08, T05, T10 · **Statut :** Fait (vérifié) · **Demande :** Tristan, 29/11/2026 (retours de recette sur téléphone)

## 1. La page remontait au défilement (urgent)
- **Cause, reproduite** (Pixel 7 émulé, vrais événements tactiles) : le glisser tactile démarrait après 200 ms d'appui. Poser le doigt un instant sur une carte avant de balayer vers le haut (pour descendre) devenait un glisser de carte vers le haut ; le défilement automatique faisait remonter la page (de 900 à 102 px). Le correctif iPhone du matin (cartes non sélectionnables) avait rendu ce glisser possible sur iOS.
- **Correctif** : appui long de 500 ms, doigt immobile (tolérance 6 px), comme les applications natives ; vibration courte au début du glisser (Android). Après correction : appui de 250 et 400 ms puis balayage = la page descend ; appui de 650 ms = glisser.
- **Retour Android du même jour** (« la page remontait », puis « il ne voit pas les skins quand il clique sur le perso ») : même cause probable. Un toucher un peu long devenait un glisser, donc la galerie de skins ne s'ouvrait pas.
- Test : `editor.spec.ts` (appui de 250 ms puis balayage : défilement, aucun glisser ; appui long : glisser).

## 2. Skins Immortalized Legend absents
- Cause : décision T01 D3 (un produit à paliers = une seule carte, sous le palier de départ).
- **D3 révisée** (`docs/regles.md`) : chaque palier est une carte ; absent de CommunityDragon, il hérite de la rareté et des gammes de son palier de départ. Appliqué dans `scripts/catalog/build.ts` et dans la référence `scripts/rules-examples.mjs` ; fixture `reports/rules-examples.json` régénérée.
- 5 entrées de plus en 16.23.1 (2 145) : Immortalized Legend Ahri, Kai'Sa, Tristana (Transcendent), K/DA ALL OUT Seraphine Rising Star et Superstar (Ultimate). Catalogue republié (images vérifiées), 107 gammes inchangées, copie figée des tests rafraîchie.

## 3. Année des rééditions
- `splitYear` (`src/editor/cardText.ts`) : « Prestige K/DA Kai'Sa (2022) » → nom « Prestige K/DA Kai'Sa », année « 2022 » (16 rééditions 2022 en 16.23).
- Pastille en bas à droite de l'illustration (cartes, galerie et grand aperçu, image exportée), dessinée en CSS (`data-year`) pour que le texte visible reste « nom, rareté » ; le nom accessible donne « …, Mythic, 2022 edition » (WCAG 2.5.3) et l'infobulle le nom complet.

## Vérification
`pnpm check` vert (387 unitaires, 339 E2E, axe compris) ; vue 10 régénérée (groupe Transcendent à 6) ; rendu relu (carte, galerie).

## 4. « Reset skins » (ajout du 29/11)
- Mode Best : bouton à côté du filtre « Gender » qui remet le skin de base à tous les champions, sans toucher aux rangs ni aux positions. Confirmation d'abord (`SkinsResetDialog`, nombre de champions concernés), puis toast avec Undo ; grisé sans skin choisi.
- Domaine : `resetChoices` et `chosenSkinCount` (`src/domain/ranking.ts`), testés.
- E2E `filters.spec.ts` : bouton grisé qui explique, Cancel sans effet et focus rendu, confirmation, Undo, absent hors mode Best, axe sur la confirmation.

## 5. Galerie de skins vide sur iPhone (retour du 01/12)
- Symptôme (capture de Tristan, Safari et Chrome iOS) : en Best, toucher Annie ouvre la galerie ; titre, « 20 skins » et « Move Annie to… » visibles, grille absente. C'était aussi le « il ne voit pas les skins » de l'ami de Tristan.
- Cause : en panneau bas, la galerie n'avait qu'une `max-height` ; son corps (`flex: 1`, base 0) recevait sur iOS un espace libre nul, donc une grille de hauteur 0.
- Correctif (`src/ui/app.css`, sous 700 px) : hauteur explicite du panneau (86dvh, repli 86vh) ; corps et grille en `flex: 1 1 auto`, `min-height: 0`, la grille défile entre l'en-tête et le pied.
- Test E2E `skin-picker.spec.ts` (mobile-360 et WebKit iPhone 13, `@smoke`) : grille d'au moins 200 px occupant l'espace entre en-tête et pied, première carte visible à l'écran, défilement jusqu'à la dernière, choix au toucher. Limite : le WebKit de Playwright (Linux) ne reproduisait pas le bug avant correctif ; la validation finale est sur iPhone réel.

