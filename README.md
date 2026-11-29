# League of Skins

Site de fan, non officiel, pour composer des tier lists de skins League of Legends (six modes, voir `docs/regles.md`). L'interface est en anglais ; la documentation du projet est en français.

> Aucune diffusion publique avant l'enregistrement Riot documenté dans `docs/policy.md` (T15). Le site renvoie `X-Robots-Tag: noindex` d'ici là.

## Prérequis

- Node **22** (≥ 22.18, version de `.nvmrc`) : `nvm install && nvm use`
- pnpm via Corepack, version figée par `packageManager` : `corepack enable`

```sh
pnpm install --frozen-lockfile
```

## Commandes

| Commande | Rôle |
|---|---|
| `pnpm dev` | Serveur de développement Vite (http://localhost:5173) |
| `pnpm build` | Typecheck (`tsc -b`) puis build de production dans `dist/` |
| `pnpm preview` | Sert `dist/` (http://localhost:4173) |
| `pnpm lint` | ESLint (flat config, type-aware, jsx-a11y strict), zéro avertissement toléré |
| `pnpm typecheck` | `tsc -b --noEmit` sur l'app, l'outillage/domaine et `scripts/` |
| `pnpm test` | Tests unitaires Vitest (`src/**/*.test.ts`, `scripts/**/*.test.ts`) |
| `pnpm test:watch` | Vitest en mode watch |
| `pnpm e2e` | Playwright sur le build de production, projets `desktop-1440` et `mobile-360`, avec axe |
| `pnpm check` | lint → typecheck → test → catalog:validate → build → e2e (ce que fait la CI) |
| `pnpm cf:dev` | `wrangler dev` : sert `dist/` comme en production (en-têtes `_headers`, repli SPA), http://localhost:8787 |
| `pnpm cf:check` | `wrangler deploy --dry-run` pour `staging` et `production` (sans compte Cloudflare) |
| `pnpm rules:examples` | Contrat T01 : `scripts/rules-examples.mjs` (réseau) |
| `pnpm probe:sources` | Sonde T02 : `scripts/probe-sources.ts` (réseau, ~4 300 requêtes, hors CI) |
| `pnpm catalog:sync` | T05 : synchronise `public/catalog/` depuis Data Dragon (`--version 16.23.1`, `--cache <dir>`). Réseau, ~4 300 HEAD d'images, environ 5 min, hors CI. Voir `docs/catalogue.md` |
| `pnpm catalog:validate` | T05 : valide le catalogue publié, hors ligne (CI) ; `--images 40` ajoute un HEAD sur un échantillon |

Première exécution des E2E : `pnpm exec playwright install chromium`.

## Prévisualisation locale

```sh
pnpm build && pnpm preview   # build servi par Vite
pnpm build && pnpm cf:dev    # build servi par le runtime Cloudflare (workerd)
```

## Déploiement

Cloudflare Workers Static Assets, configuration dans `wrangler.jsonc`. Un petit script (`worker/index.ts`) ne voit que les pages HTML : il renvoie un vrai 404 pour une adresse inconnue ; les fichiers statiques sont servis sans lui.

- **Production** : Worker `lol-skins`, https://lol-skins.bluestarz.workers.dev (en-tête `noindex` jusqu'à T15). Cloudflare Workers Builds (dépôt GitHub relié) le construit et le déploie **à chaque push sur `main`**.
- **Staging** : `--env staging` (`lol-skins-staging`). La porte de publication du catalogue le sert en local (`pnpm cf:staging`, sans identifiants) ; un déploiement distant est optionnel.
- **Catalogue** : synchronisé, validé et publié automatiquement par `.github/workflows/catalog.yml` toutes les 6 heures (T14, `docs/catalogue.md` §9).

## Arborescence

```text
src/
  app/         routeur (react-router), layout, résolution des routes de mode
  components/  Header, ThemeToggle, ModeCard, Footer, Dialog (modal natif)
  catalog/     schéma zod du catalogue et URL d'image Data Dragon (partagés avec scripts/) — T05
  domain/      logique pure, sans React ni DOM (typecheck sans lib DOM) — T07
  data/        chargement du catalogue publié (validé, Retry) — T08
  editor/      éditeur de tier list : rangs, réserve, glisser-déposer dnd-kit, Move to…, TierMenu — T08
  assets/      gemmes de rareté (CommunityDragon 16.23), importées par Vite
  feedback/    annonces aria-live et toasts (FeedbackProvider)
  home/        les six modes de l'accueil (titres, phrases, splashs)
  pages/       accueil, pages d'attente des modes, 404
  theme/       thème Light/Dark : résolution (aussi dans le script inline d'index.html), stockage, synchro
  ui/          tokens.css (jetons sémantiques), base.css, motion.ts (reduced motion, transitions de vue)
  legal.ts     mentions Riot et crédits, à l'identique de docs/policy.md §3
tests/e2e/     Playwright
public/        fichiers statiques, dont _headers (en-têtes Cloudflare) et catalog/ (catalogue généré, T05)
scripts/       contrats T01/T02, synchro et validation du catalogue (catalog/, overrides.json)
docs/          règles, politique, catalogue
reports/       fixtures et rapports générés
tasks/         tickets (tasks/done/ pour les terminés)
```

## CI

`.github/workflows/ci.yml`, à chaque push sur `main` et chaque PR : install figée, lint, typecheck, tests, validation du catalogue (hors ligne), build, validation Cloudflare, E2E. Actions épinglées par SHA.
