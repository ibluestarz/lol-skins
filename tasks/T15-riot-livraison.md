# T15 — Enregistrement Riot, mentions, livraison et suivi

**Dépend de :** T02, T14 · **Statut :** À faire · **Responsable :** Tristan

> Note du 29/11 (T14) : la production existe déjà, avant l'enregistrement : Worker `lol-skins`, https://lol-skins.bluestarz.workers.dev, déployé par Cloudflare Workers Builds à chaque push sur `main`, avec `noindex` sur toutes les pages (accord de Tristan le 28/11 : en ligne, non annoncé). Le catalogue s'y publie seul (`docs/catalogue.md` §9). **Préalables T14 (Tristan) :** (1) [fait le 29/11] Settings → Actions → General : « Read and write permissions » et « Allow GitHub Actions to create and approve pull requests » ; (2) vérifier qu'aucune protection de `main` ne refuse le push de `github-actions[bot]` ; (3) ~~lancer une fois le workflow Catalog en `workflow_dispatch` avec `rehearsal = true`, puis avec `dry_run = true`, et archiver les deux runs ici~~ fait le 29/11 : Catalog #1 (`rehearsal`, commit `4b26f0c`, vert en 3 min 37 s, compte rendu en artefact) et Catalog #2 (`dry_run`, commit `4b26f0c`, job de publication vert en 17 s : inchangé, aucune publication) ; (4) facultatif : secrets `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` et variable `STAGING_URL` (staging distant), secret `CATALOG_BOT_TOKEN` (CI sur les PR de familles). Le domaine définitif de l'étape 5 se reporte dans la variable `PRODUCTION_URL`.

## Objectif
Mettre en ligne publiquement en conformité avec les règles de Riot, puis suivre le produit patch après patch.

## Étapes
1. Page `/about` (en anglais) : projet de fan indépendant, gratuit, sans compte ni télémétrie, crédits Data Dragon et CommunityDragon, contact. **Fait le 29/11** : `src/pages/AboutPage.tsx`, lien dans le pied de page, contact = X, GitHub et TikTok `ibluestarz` sans adresse e-mail (choix de Tristan, `src/contact.ts`) ; E2E `about.spec.ts` (mentions exactes, liens, axe dans les deux thèmes, 360 px).
2. Mention légale : texte en vigueur recopié depuis la page Riot (le texte du prototype est à revérifier), visible sur toutes les pages.
3. Enregistrer le produit sur le Developer Portal et documenter le statut réel (soumis, en revue, approuvé) avec la date dans `docs/policy.md`. **Aucune diffusion publique avant ce statut documenté.**
4. En cas de doute sur les visuels ou les sources, poser la question à Riot et l'archiver.
5. Checklist de mise en ligne : domaine, HTTPS, environnement production, catalogue sain, E2E sur prod, 404, robots et sitemap, métadonnées. **En cours** : `docs/mise-en-ligne.md` §1 (404 réel, robots.txt et sitemap préparés, E2E sur la production, métadonnées ; restent le domaine et les appareils réels).
6. Contrôle après déploiement : les six modes, Swain et Fizz, thèmes, mobile. **Écrit** : `docs/mise-en-ligne.md` §2 (`pnpm catalog:smoke`, `pnpm e2e:prod`), automatique à chaque publication du catalogue.
7. Procédure du patch suivant : vérifier le passage planifié, le rapport de rapprochement et `reports/gaps.md`. **Écrite** : `docs/mise-en-ligne.md` §3.

## Scénarios
- Étant donné la production, quand j'ouvre n'importe quelle page, alors la mention légale et les crédits sont visibles.

## Vérification
Checklist signée avec responsable, date et statut réel de chaque ligne.

## Définition de terminé
Checklist complète. Le statut Riot est documenté sans être présumé. Le contrôle après déploiement et la procédure du patch suivant sont écrits.
