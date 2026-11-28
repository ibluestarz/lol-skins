# T14 — Détection de patch, validation, publication et reprise

**Dépend de :** T05, T06, T13 · **Statut :** À faire

## Objectif
Les nouveaux skins arrivent en production sans saisie, et un mauvais jeu de données n'est jamais publié.

## Périmètre
`.github/workflows/catalog.yml`, scripts de synchro et de validation, déploiement Cloudflare (staging puis production).

## Étapes
1. Déclencheurs : `schedule: '0 */6 * * *'` et `workflow_dispatch`. `concurrency: catalog-publish` pour sérialiser les publications.
2. Lire `current.json` en production, puis `versions[0]`. Si la version est égale : recalculer `contentHash` (fiches et gammes) et arrêter si rien ne change.
3. Synchroniser, valider, tester (unitaires + E2E courts), déployer en staging, faire un smoke test, puis déployer en production.
4. En cas d'échec : garder le catalogue en ligne, publier le journal en artefact, ouvrir ou mettre à jour une issue. Le passage suivant réessaie. Reprise idempotente (mêmes entrées, même sortie, même hash).
5. Gammes en retard : publier les skins (`familyIds` vides), puis rattacher au passage suivant.
6. Retour arrière : `workflow_dispatch` avec `rollback=true` pour rebasculer `current.json` vers `previous`.
7. L'UI affiche « Catalog patch » et « Last updated ».

### Nouveaux arrivants et nouvelles gammes, à chaque patch
- **Nouveaux skins et champions :** automatique. Ils entrent au catalogue, arrivent en réserve des brouillons concernés, et les compteurs et seuils sont recalculés. Aucune saisie.
- **Nouvel ID de ligne source** (`skinLines[].id` inconnu de `family-map.json`) :
  - S'il prolonge une famille existante (même nom de base dans `skinlines.json`, par exemple une nouvelle saison de Star Guardian), il n'est pas publié comme famille séparée. Le workflow ouvre une PR qui l'ajoute aux `sourceLineIds` de la famille, avec la liste des skins concernés.
  - Sinon, c'est une nouvelle famille : elle est créée avec le nom de `skinlines.json`, proposée automatiquement dès qu'elle atteint 6 champions, et ajoutée par PR à `family-map.json` et `data/target-families.json`.
- **Liste de contrôle :** chaque passage régénère `reports/families-diff.md`. Les changements de nombre de champions (nouveaux skins dans une gamme) mettent à jour `target-families.json` dans la même PR, pour relecture.
- **Garde-fous :** une famille attendue qui disparaît ou passe sous le seuil bloque la publication. Une PR non relue ne bloque pas les nouveaux skins : ils restent jouables dans les autres modes.

> Note du 28/11 (recette) : deux exigences de `docs/recette.md` relèvent de ce ticket, car le site ne lit aucune source de gammes en direct (gammes figées dans le catalogue publié). **E6** : en cas d'échec de la source des gammes (503), publier avec le dernier mapping vérifié et afficher le bandeau de repli « Skin line source unavailable. Using the last verified mapping from <date>. » (vue « State — skin line source unavailable » de la maquette). **E7** : une synchro invalide laisse la version précédente servie.

## Scénarios
- Étant donné un nouveau patch avec un skin de plus, quand le passage planifié tourne, alors le skin est en production sans intervention et arrive en réserve des brouillons existants.
- Étant donné un catalogue invalide (une base manquante), alors rien n'est publié et une issue est créée.
- Étant donné trois passages (patch, gammes en retard, rien), alors on obtient deux déploiements puis zéro (E10).

## Vérification
Exécution en staging avec des catalogues de test : ajout, enrichissement tardif, jeu invalide, rollback.

## Définition de terminé
Nouveau skin publié sans saisie, enrichissement tardif repris, jeu invalide écarté, retour arrière testé en staging.
