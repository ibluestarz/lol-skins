# T03 — Initialiser le dépôt, les scripts, les contrôles CI et la prévisualisation locale

**Dépend de :** T01 · **Statut :** Fait (vérifié)

## Objectif
Avoir un dépôt reproductible, avec lint, typecheck, tests et build verts dès le premier commit.

## Périmètre
React 19, TypeScript strict, Vite, ESLint (flat config), Vitest, Playwright, pnpm, Wrangler (Cloudflare Workers Static Assets) avec les environnements `staging` et `production`. GitHub Actions `ci.yml`.

## Entrées
Arborescence de `CLAUDE.md`, prototype.

## Sorties
`package.json` aux versions exactes, `pnpm-lock.yaml`, `.nvmrc` (22), `tsconfig.json` (`strict`, `noUncheckedIndexedAccess`), `eslint.config.js`, `vite.config.ts`, `playwright.config.ts` (projets `desktop-1440` et `mobile-360`), `wrangler.toml`, `.github/workflows/ci.yml`, une page `/` minimale en anglais (`lang="en"`).

## Étapes
1. `pnpm create vite` (react-ts), puis verrouiller les versions (pas de `^`).
2. Ajouter les scripts de `CLAUDE.md`.
3. Écrire un test Vitest factice dans `domain/` et un test Playwright qui ouvre `/`.
4. CI : install figée, lint, typecheck, test, build, e2e.
5. Prévisualisation : `pnpm preview` et `wrangler dev`.

## Scénarios
- Étant donné un clone propre, quand je lance `pnpm install --frozen-lockfile && pnpm build`, alors `dist/` est produit sans avertissement TS.

## Vérification
`pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm e2e` réussissent en local et en CI.

## Définition de terminé
CI verte sur `main`, README des commandes à jour.

## Écarts et décisions (27/11/2026)

Entrées absentes : `CLAUDE.md` (arborescence et scripts), prototype, maquettes. Les scripts et l'arborescence sont donc fixés ici et documentés dans `README.md`. La page `/` est une page d'attente que T04 remplace.

1. **Versions exactes mais compatibles.** Les dernières versions de TypeScript (7.0.2) et d'ESLint (10.15) cassent typescript-eslint (TS `< 6.1`) et jsx-a11y (ESLint `≤ 9`). Versions retenues : TypeScript 6.0.3, ESLint 9.39.5. `.npmrc` : `save-exact=true` (plus aucun `^` à l'avenir), `engine-strict=true`.
2. **pnpm 12 figé** par `packageManager` (Corepack, lu aussi par la CI). `engines.node` : `>=22.18`, la première 22.x qui exécute `scripts/probe-sources.ts` sans option. `.nvmrc` : `22`.
3. **Chaîne d'approvisionnement.** Wrangler figé en 4.168.0, pas en 4.169.0 : celle-ci, publiée le jour même, aurait demandé de contourner le délai `minimumReleaseAge` de pnpm. Scripts d'installation autorisés nommément (`allowBuilds` : esbuild, workerd) dans `pnpm-workspace.yaml`.
4. **Projet créé à la main**, sans `pnpm create vite` : l'assistant est interactif et apporte un gabarit (compteur, logos, `^`) à supprimer. Le résultat est le même.
5. **`wrangler.jsonc` au lieu de `wrangler.toml`** : c'est le format que Cloudflare recommande pour les nouveaux projets, et certaines options n'existent qu'en JSON. Worker sans script, `not_found_handling: single-page-application` (routes `/edit/...` et `/select/:mode` de T04), environnements `staging` et `production`. La CI valide la configuration par `wrangler deploy --dry-run` sur les deux environnements. Pas de déploiement réel (T15).
6. **Un vrai test au lieu d'un test factice** : `src/domain/draftKey.contract.test.ts` vérifie chaque clé de `reports/rules-examples.json` contre `DRAFT_KEY_RE` (contrat T01), ainsi que neuf rejets. Le domaine est aussi vérifié **sans lib DOM** (`tsconfig.node.json`) : un accès au DOM depuis `src/domain` fait échouer le typecheck.
7. **E2E sur le build de production** (`vite preview`), avec axe : aucune violation sérieuse ou critique, en clair et en sombre, sur les deux projets. Le test vérifie aussi le repli SPA d'une route client.
8. **Mentions Riot dès la première page** (politique C5) : `src/legal.ts` reprend `docs/policy.md` §3 à l'identique, et l'E2E les compare mot pour mot. `public/_headers` : `noindex` (aucune diffusion avant T15), `nosniff`, `Referrer-Policy`, `Permissions-Policy`, CSP `frame-ancestors 'none'`, COOP, `/assets/*` immuable. Pas de sourcemaps en production.
9. **`scripts/` typecheckés et lintés.** Correctifs sans effet sur le comportement de `probe-sources.ts` : `as const` sur `NOTICES`, une variable inutilisée retirée, trois corrections de lint. Plus un bug corrigé : `--out-dir` absolu était concaténé à la racine du dépôt (`join` remplacé par `resolve`). `rules-examples.mjs` (contrat T01) est lint en JS de base et n'a pas été modifié. La règle `non-nullable-type-assertion-style` est désactivée parce qu'elle contredit `no-non-null-assertion`.
10. **CI durcie** : `permissions: contents: read`, `concurrency`, `timeout-minutes`, actions épinglées par SHA, caches pnpm et navigateurs Playwright, rapport téléversé en cas d'échec, télémétrie Wrangler coupée. La sonde réseau de T02 n'est pas dans la CI (environ 4 300 requêtes, prévue pour T14).

## Journal de vérification (27/11/2026, Node 22.23.5, pnpm 12.23.0)

- `pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm e2e` : vert (25 tests unitaires, 14 E2E sur `desktop-1440` et `mobile-360`).
- `pnpm cf:check` : les deux dry-runs passent. `wrangler dev` : en-têtes `_headers` servis, `/select/lines` → 200 HTML, `/assets/*` immuable, `/_headers` non exposé.
- Captures 1440 et 360, en clair et en sombre : aucun message de console.
- Non-régression T01/T02 : `rules-examples.mjs` régénère une fixture identique octet pour octet ; `probe-sources.ts` donne 56/56 contrôles et trois rapports identiques octet pour octet.
- Clone propre : `pnpm install --frozen-lockfile && pnpm build` produit `dist/` sans avertissement TS.
- CI GitHub Actions verte sur `main` (5652f5e) : https://github.com/ibluestarz/lol-skins/actions/runs/46024256955
