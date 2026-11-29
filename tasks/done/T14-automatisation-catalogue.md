# T14 — Détection de patch, validation, publication et reprise

**Dépend de :** T05, T06, T13 · **Statut :** Fait (vérifié)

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

## Réalisation (29/11/2026)

Livrables : `.github/workflows/catalog.yml` ; `scripts/catalog-pipeline.ts` (`plan`, `smoke`, `rollback`, `propose-families`) ; `scripts/catalog/pipeline.ts`, `proposals.ts`, `scenarios.ts` et leurs tests ; `scripts/catalog-rehearsal.ts` ; `data/catalog-rejected.json` ; bandeau E6 (`src/selector/SelectorPage.tsx`). Documentation : `docs/catalogue.md` §9.

### Écarts au ticket, et pourquoi (relecture « senior »)

1. **Production = push sur `main`.** Le dépôt est relié à Cloudflare Workers Builds (Worker `lol-skins`, https://lol-skins.bluestarz.workers.dev) : publier, c'est commiter le catalogue sur `main` (le catalogue est versionné, l'historique git sert d'archive), puis attendre que la production serve la nouvelle empreinte et la contrôler. `wrangler.jsonc` est aligné : `lol-skins` par défaut, `env.staging` → `lol-skins-staging` ; l'environnement `production` inexistant est retiré.
2. **Staging sans secret.** La porte de publication sert le build avec `wrangler dev --env staging` (même Worker, mêmes `_headers`) dans le runner, puis `smoke` et les E2E `@smoke` sur le catalogue réel. Le staging distant s'ajoute si les secrets Cloudflare existent.
3. **Bloquant trouvé : les tests figeaient le catalogue publié** (2140, 173, 107, Star Guardian…). Le premier patch automatique aurait échoué à ses propres tests, et la CI de `main` ensuite. Les tests du domaine, les E2E, les références visuelles et les contrôles manuels T06 lisent désormais une copie figée (`tests/fixtures/catalog-16.23.1.json`) ; les parcours `@smoke` de la publication tournent sur le catalogue réel, sans compte en dur.
4. **Bloquant trouvé : une famille qui franchit le seuil faisait échouer `check-families`.** Le ticket ne bloque que la disparition et le passage sous le seuil : la garde est maintenant dans la synchro (rien n'est écrit), et un `extra` avertit puis part en PR vers `target-families.json`.
5. **Nouvelles gammes jamais publiées sans relecture.** Les skins sortent tout de suite (sans cette famille) ; la PR propose le rattachement ou la nouvelle famille, car un identifiant de famille est une clé de brouillon. Le champ du ticket `sourceLineIds` est `lines` dans `family-map.json`. Les comptes de champions vivent dans `reports/families-diff.md` (la liste cible ne porte que des noms).
6. **Coût :** la comparaison au catalogue publié précède désormais les 4 287 requêtes d'image : un passage sans changement ne fait aucun HEAD.
7. **`previous` = le catalogue servi juste avant**, même à version égale (sinon le retour arrière sautait l'état d'avant un enrichissement tardif). Un retour arrière inscrit l'empreinte retirée dans `data/catalog-rejected.json` : sans cela, le passage suivant l'aurait republiée.
8. **E6 :** une panne de `skinlines.json` sur un contenu inchangé ne republie rien (le bandeau ne clignote pas d'un passage à l'autre) ; il s'affiche quand un nouveau contenu a dû être publié pendant la panne, à l'identique de la vue 23 de la maquette.

### Vérification

- `pnpm check` vert (lint, typecheck, 362 tests unitaires dont E10, rollback sur un vrai dépôt git, propositions, scénarios ; validation ; familles ; build ; E2E sur les trois projets, références visuelles existantes inchangées + vue 23).
- `pnpm catalog:rehearsal --e2e` : `reports/catalog-rehearsal.md`, 9 contrôles sur 9 (ajout, gammes en retard, rien = 0 déploiement, jeu invalide, 503, retour arrière, empreinte retirée).
- Vue 23 relue côte à côte avec la maquette (`pnpm recette:visual`) : bandeau identique.
- `actionlint` non disponible sur le poste : workflow relu à la main et analysé en YAML.
- Production (29/11, 01:38) : après autorisation du dépôt dans l'app GitHub « Cloudflare Workers and Pages » (le push de `be011f6` n'avait déclenché aucun build), le push suivant a été construit et déployé par Workers Builds ; `pnpm catalog:smoke --url https://lol-skins.bluestarz.workers.dev --expect-repo` : 10 contrôles sur 10.

### Rejeu sur GitHub (fait le 29/11)

Catalog #1 (`rehearsal`) et Catalog #2 (`dry_run`) verts sur `4b26f0c`.

### Préalables de T15 (rappel)

Réglages du dépôt (`docs/catalogue.md` §9.6), puis `workflow_dispatch` Catalog avec `rehearsal`, puis avec `dry_run`, et archiver les deux runs. La répétition sur les runners GitHub remplace l'« exécution en staging » du ticket, faute de secrets Cloudflare.

### Complément du 29/11 : veille des mentions Riot

`docs/policy.md` §7 demandait à T14 de relancer `scripts/probe-sources.ts` à chaque patch, avec blocage en cas de dérive. Ce n'était pas fait. La sonde complète ne convient pas à un passage planifié : elle revérifie toutes les images et attend des IDs de gammes figés en 16.23, donc elle échouerait au premier nouveau patch. Sa partie politique est donc extraite dans `scripts/policy-watch.ts` (partagée avec la sonde, testée sans réseau) et lancée à chaque passage, avant la synchro (`pnpm policy:check`). Elle vérifie en plus que `src/legal.ts` affiche les deux mentions à l'identique. Premier passage : la page CommunityDragon citée (`/docs/assets`) répond 404, et le même texte est relu dans le dépôt de documentation officiel de CommunityDragon (`docs/policy.md` §2).

