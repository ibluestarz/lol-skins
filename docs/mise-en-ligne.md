# Mise en ligne et suivi (T15)

Checklist du ticket T15 (étapes 5 à 7). Chaque ligne porte son responsable, sa date et son **statut réel**, jamais présumé. Le site est en ligne mais **non annoncé** : `noindex` sur toutes les pages tant que Riot n'a pas approuvé le produit (`docs/policy.md` §1).

## 1. Checklist de mise en ligne

| # | Contrôle | Responsable | Date | Statut | Preuve |
|---|---|---|---|---|---|
| 1 | Enregistrement Riot, statut documenté | Tristan | 29/11/2026 | **Soumis, revue en attente**, domaine vérifié | `docs/policy.md` §1 |
| 2 | Domaine définitif | Tristan | — | En attente de la réponse de Riot sur le nom (question R1) : aucun domaine réservé | `docs/policy.md` §6 |
| 3 | HTTPS | Claude | 29/11/2026 | ✔ `https://lol-skins.bluestarz.workers.dev` (certificat Cloudflare) | `pnpm catalog:smoke` |
| 4 | Environnement production | Claude | 29/11/2026 | ✔ Worker `lol-skins`, déployé par Workers Builds à chaque push sur `main` | `docs/catalogue.md` §9.1 |
| 5 | Catalogue sain | Claude | 29/11/2026 | ✔ 10 contrôles `smoke` (schéma, empreinte recalculée, cache, pages, noindex) + veille des mentions | `pnpm catalog:smoke --url … --expect-repo`, `pnpm policy:check` |
| 6 | E2E sur la production | Claude | 29/11/2026 | ✔ 27 parcours `@smoke` (desktop, mobile, WebKit) verts sur le site réel ; rejoués à chaque publication du catalogue | `pnpm e2e:prod`, workflow Catalog |
| 7 | 404 | Claude | 29/11/2026 | ✔ Une adresse inconnue renvoie la page « Page not found » avec un vrai **404** (`worker/index.ts`, routes de `src/app/knownRoute.ts`) | `smoke` : « adresse inconnue → 404 » |
| 8 | robots.txt et sitemap | Claude | 29/11/2026 | Préparés : `robots.txt` autorise l'exploration (pour que le `noindex` soit lu), `sitemap.xml` liste les 8 pages stables. **À l'approbation** : retirer `noindex` de `public/_headers`, ajouter la ligne `Sitemap:` à `robots.txt` | `src/app/knownRoute.test.ts` |
| 9 | Métadonnées | Claude | 29/11/2026 | ✔ Titre par page, description, Open Graph (sans logo Riot), `lang="en"` | `home.spec.ts` |
| 10 | Mentions légales et crédits sur chaque page | Claude | 29/11/2026 | ✔ Pied de page sur toutes les routes, page `/about`, veille à chaque passage | `home.spec.ts`, `about.spec.ts`, `pnpm policy:check` |
| 11 | Appareils réels (iPhone, Android) | Tristan | — | À faire (`docs/recette.md` §2.2) | — |
| 12 | Installation comme application | Claude | 29/11/2026 | ✔ Manifeste (`public/manifest.webmanifest`, affichage `standalone`), icônes PNG 192, 512 et 512 « maskable », icône iPhone 180 ; Chrome ne relève aucune erreur. Pas de service worker (plus exigé par Chrome ; pas de mode hors ligne) | `install.spec.ts` ; retour d'un testeur Android le 29/11 |

Observation : Cloudflare réécrit `+` en `%2B` dans les adresses de tier list partagées (`/edit/multi/Fizz+Swain` → 307 vers `…Fizz%2BSwain`). L'application gère les deux formes. Comportement d'origine de la plateforme, sans effet pour le joueur.

## 2. Contrôle après déploiement

Automatique à chaque publication du catalogue (workflow Catalog). À la main après tout autre déploiement :

```bash
pnpm catalog:smoke --url https://lol-skins.bluestarz.workers.dev --expect-repo   # 11 contrôles HTTP
pnpm e2e:prod                                                                    # parcours @smoke sur le site réel
```

Les parcours `@smoke` couvrent : les six modes et le retour par le nom du site, Swain et Fizz (Best enchaîné, Selected), la bascule de thème, le rechargement, la page About, desktop, mobile 360 px et WebKit (iPhone 13).

## 3. Procédure du patch suivant

Rien à saisir : le workflow Catalog tourne toutes les 6 heures (`docs/catalogue.md` §9).

1. **Nouveau patch publié par Riot** : au plus 6 heures après la mise à jour de Data Dragon, un commit `chore(catalog): publish <version>` de `github-actions[bot]` arrive sur `main`, puis la production sert le nouveau catalogue. Faire `git pull` avant de travailler.
2. **Si une issue `catalog-sync` s'ouvre** : lire le résumé du run lié et son artefact (`reports/sync-<version>.json`, `reconcile-<version>.json`). Causes habituelles : image introuvable (ajouter un correctif sourcé à `scripts/overrides.json`, `reports/gaps.md` G11), famille attendue sous le seuil (documenter l'écart dans `data/target-families.json`), dérive des mentions Riot (relire `docs/policy.md`). Le catalogue en ligne ne change pas tant que ce n'est pas réglé.
3. **Si une PR `bot/catalog-families` s'ouvre** : relire chaque identifiant de famille proposé (c'est une clé de brouillon, il ne changera plus), puis fusionner. La fusion publie.
4. **Rapport de rapprochement** : `reports/reconcile-<version>.json` (lignes inconnues, raretés inconnues) et `reports/families-diff.md` (comptes par famille) sont commités à chaque publication.
5. **Catalogue fautif en ligne** : Actions → Catalog → Run workflow, cocher le retour arrière, indiquer la raison.

## 4. Journal

| Date | Contrôle | Résultat |
|---|---|---|
| 29/11/2026 | Workflow Catalog sur GitHub : `rehearsal` (#1), `dry_run` (#2) | ✔ (Tristan) |
| 29/11/2026 | `pnpm catalog:smoke` sur la production | ✔ 10/10 (avant l'ajout du contrôle 404) |
| 29/11/2026 | Après déploiement du Worker (`9ce8aca`) : `pnpm catalog:smoke` et `pnpm e2e:prod` | ✔ 11/11 (dont 404 réel) ; ✔ 27 parcours `@smoke` |
