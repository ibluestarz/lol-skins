# T20 — Tri « Date added » (emotes, icônes), patch sans cercle, nouveau logo

**Dépend de :** T14, T19 · **Statut :** Fait (vérifié) · **Demande :** Tristan, 01/12/2026

## Objectif
1. Tri par date dans Emotes et Summoner Icons.
2. Numéro de patch de la barre sans cercle.
3. Nouveau logo dans l'onglet et dans la barre. Première version : « LoS » doré au-dessus du masque des skins de base (`4d2fbdc`), remplacée le jour même par le logo dessiné par Tristan.

## Réalisation
- **Dates** : patch d'ajout aux fichiers du jeu, pas une sortie, d'où « Date added » et « Added in patch … ». Sources, règles, contrôles et limites : `docs/catalogue.md` §10.4. 2 444 emotes sur 2 444 et 5 102 icônes sur 5 128 ; 26 icônes sans date (2 ID réattribués, 24 images provisoires).
- **Synchro** : `scripts/catalog/added.ts`, historique `data/collectible-patches.json`, patchs manqués relus, workflow `catalog.yml` mis à jour.
- **Éditeur** : `releaseOf`, `poolSorts`, `releaseLabel` ; noms des patchs dans `src/catalog/patchName.ts`.
- **Barre et logo** : `Header.tsx`, `app.css`, `design/logo.png` (logo de Tristan, voile transparent retiré), d'où `src/assets/logo.png`, `public/favicon.png` (remplace `favicon.svg`) et les icônes PNG de l'application.

## Vérification
- `pnpm check` : 418 tests unitaires, 387 E2E (39 ignorés). `pnpm cf:check` : Worker de 5,46 Kio.
- Worker local, données réelles : `catalog:smoke` et 52 parcours `@smoke` (2 ignorés).
- Deux synchros de suite : la seconde ne change rien. Échantillon de 417 objets (patchs 9.2, 12.8, 14.17 et 16.20) : absents du patch précédent, présents dans celui enregistré.
- Captures : la tolérance de 1 % ne signalait pas le changement de la barre. Les 23 ont été régénérées et comparées à une construction de `b346505` : sous la barre, seulement des écarts de rendu (dégradés, textes décalés d'environ 1 px), sans changement de contenu ni de disposition. Elles rattrapent aussi des écarts antérieurs que la tolérance cachait.
- Barre à 1440, 1000 et 360 px dans les deux thèmes, sans débordement ni erreur ; logo relu sur fond clair et sombre, jusqu'à 16 px.

## Reste à faire
- T15 : ajouter ce tri à la déclaration à faire à Riot pour T19 (`docs/policy.md` C9).
