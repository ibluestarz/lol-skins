# T22 — Mode « Items » : objets actuels et supprimés

**Dépend de :** T14, T19, T20 · **Statut :** Fait (vérifié) · **Demande :** Tristan, 04/12/2026

## Demande
Une tier list de tous les objets du jeu, qui existent ou ont existé. Filtre de mode (Summoner's Rift, ARAM, Arena, Classic, All, et les anciens modes ; modes actuels en tête) et filtre de période (This patch, Deleted, All). Exemple : ARAM + This patch donne les objets de l'ARAM: Mayhem actuel. Décisions prises avec Tristan : un seul filtre « ARAM » (avec Mayhem), une carte par objet avec ses modes en étiquette (« comme pour l'Infinity Edge »), tous les objets réels (achetables, consommables, trinkets, objets de champion, variantes et évolutions), libellé « Summoner's Rift ».

## Réalisation
- **Données** (`docs/catalogue.md` §11) : 316 archives Data Dragon `item.json` (3.6 à 16.23), historique par ID dans `data/item-history.json`, règles relues à la main dans `data/item-rules.json` (nettoyage des noms, 27 renommages, exclusions, modes imposés). `scripts/catalog/items.ts` : lecture, historique, rattrapage des patchs manqués, construction des cartes (une par nom, clé FNV-1a du nom de groupe).
- **Synchro** : nouveau type `item` du fichier des objets à collectionner (`syncCollectibles`, `validateCollectibles`, `catalog:smoke`), même règles de prudence que T19 ; workflow Catalog : `data/item-history.json` commité, déclencheurs étendus.
- **Application** : mode `items` (`/edit/items`, clé `items:all`), cartes carrées avec l'icône Data Dragon, sous-titre des modes actuels ou du retrait, filtres « Mode » et « Period » (`matchesItem`, `src/domain/search.ts`) remis à zéro par « Clear search and filters », tri « Date added ». Accueil : 9ᵉ carte dans la rangée des Emotes et des icônes.

## Vérification
- `pnpm catalog:sync` deux fois : publication (712 objets), puis « unchanged ». `pnpm catalog:validate` : 712 objets.
- Contrôle à la main : Infinity Edge (3.6, cinq IDs, Twisted Treeline jusqu'à 10.3, Dominion 8.6, Odyssey 8.21), Sightstone (Faille jusqu'à 8.1, Classic Rift aujourd'hui), Hunter's Machete, Goredrinker (Faille jusqu'à 13.24, Arena aujourd'hui), Moonflair Spellblade, Plated Steelcaps (avec Ninja Tabi), Navori Flickerblades (10.23), Anima Echo (Swarm jusqu'à 16.16), Golden Spatula.
- Vitest : `items.test.ts` (anciens fichiers sans `maps`, Classic Rift, historique, rattrapage, regroupement, renommages, exclusions, modes imposés, clés) ; `collectibles.test.ts` (synchro, filtres Mode et Period, textes et image des cartes).
- E2E `collectibles.spec.ts` : accueil → éditeur, listes Mode et Period, rang gardé par les filtres et le rechargement, export en image ; `home.spec.ts` et `journeys.spec.ts` à neuf modes ; captures de l'accueil régénérées et relues.

## Limites
ARAM et ARAM: Mayhem confondus (une seule carte dans Data Dragon) ; modes actuels du filtre écrits à la main ; patch d'ajout aux fichiers, pas de sortie. À déclarer à Riot (`docs/policy.md` C9).
