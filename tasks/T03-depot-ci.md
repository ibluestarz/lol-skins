# T03 — Initialiser le dépôt, les scripts, les contrôles CI et la prévisualisation locale

**Dépend de :** T01 · **Statut :** À faire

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
