# T19 — Modes Emotes et Summoner Icons, tri par date de sortie

**Dépend de :** T05, T07, T09, T11, T14, T16 · **Statut :** Fait (vérifié) · **Demande :** Tristan, 01/12/2026

## Objectif
1. Deux modes ouverts depuis l'accueil, « Emotes » et « Summoner Icons », chacun avec son brouillon et toutes les fonctions de l'éditeur.
2. Recherche par nom, A–Z / Z–A, rareté si elle est fiable, « Esports teams only » ; pas de filtre Gender.
3. « Release date: newest first » et « oldest first » dans les modes où la chronologie est fiable.
4. Synchronisation, IDs stables et types explicites ; une métadonnée absente ne retire jamais un objet.

## Vérification des sources (avant le code)
Sources, couverture, sources écartées et limites : `docs/catalogue.md` §10.
- **Équipes** : `esportsTeam` pour les icônes (avec liste d'exclusions), table par ID pour les emotes (618).
- **Rareté** : icônes 5 002 / 5 128 (table du client officiel) ; emotes : aucune.
- **Dates** : skins 874 / 1 972 au patch près, 173 bases au jour près ; emotes et icônes : aucune source fiable.

## Réalisation
- Données : `src/catalog/collectibles.ts` (schéma), `scripts/catalog/collectibles.ts` et `releases.ts` (synchro), `data/esports-teams.json`, `data/skin-releases.json`, `public/collectibles*/`. Branché sur `catalog:sync`, `catalog:validate`, le pipeline, le workflow, `_headers` et `wrangler.jsonc`.
- Domaine : modes `emotes` et `icons`, `CardView` par type (`kind`), `poolSorts`, `releaseOf`, option `teams`.
- Interface : `src/data/modeCatalog.ts` (chargement par mode, dates facultatives), `cardImage.ts`, `PoolToolbar`, accueil, export.

## Vérification
- Unitaires : `src/domain/collectibles.test.ts`, `scripts/catalog/collectibles.test.ts`.
- E2E : `collectibles.spec.ts` (desktop, mobile ; `@smoke` aussi sur WebKit), E8 sur les huit modes, accueil, axe dans les deux thèmes.
- Références mises à jour : trois captures de l'accueil (nouvelle rangée) et un instantané ARIA (date dans l'infobulle). Les captures de l'éditeur n'ont pas changé.
- Première synchro réelle : 7 565 illustrations contrôlées, toutes en 200. Rendu relu à 1440, 1000 et 360 px.

## Reste à faire
- T15 : déclarer ces deux modes et l'usage des illustrations CommunityDragon à Riot (`docs/policy.md` C7, C9, Q2).
