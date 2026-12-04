# LEAGUE OF SKINS — guide pour Claude Code

Site de fans **en anglais** pour classer les illustrations des skins de League of Legends PC. Statique, sans compte, sans télémétrie. Brouillons dans `localStorage`.

> Les docs et les tickets sont en français. Tout ce que voit le joueur (UI, aria, erreurs, métadonnées, mentions légales) est **en anglais**.

## État au 01/12/2026

| Élément | État |
|---|---|
| Maquettes et prototype | `design/claude/LEAGUE OF SKINS.html` (24 vues et prototype complet) : **le rendu fait foi**. Intention et écarts assumés dans `design/claude/design.md` (section « Mise en œuvre ») ; conformité vue par vue dans `reports/recette-visuelle.md` (T13) |
| Dépôt React/TS/Vite | En place. T01 à T14, T16 (export en image), T17 (filtre par genre, Select all, titre exporté), T18, T19 (modes Emotes et Summoner Icons, tri par date), T20 (« Date added », nouveau logo), T21 (cadrage de l'accueil) et T22 (mode Items) faits et vérifiés (`tasks/done/`). T15 en cours (réponse Riot, appareils réels) |
| Catalogue | Publié dans `public/catalog/<version>/` depuis Data Dragon et CommunityDragon (T05, T06) : 16.23.1 = 173 champions, 2 145 entrées (paliers Immortalized Legend et K/DA ALL OUT inclus depuis le 29/11, `docs/regles.md` D3), 202 familles dont 107 proposées (`scripts/family-map.json`, `data/target-families.json`). **Synchro automatique** toutes les 6 h (`.github/workflows/catalog.yml`, T14, `docs/catalogue.md` §9) : `github-actions[bot]` commite les nouveaux catalogues sur `main` (faire `git pull`) et ouvre les PR de familles sur `bot/catalog-families`. Les tests servent une copie figée (`tests/fixtures/catalog-16.23.1.json`) : ne jamais écrire en dur les totaux du catalogue publié |
| Emotes, icônes, dates (T19) | `public/collectibles/current.json` → `public/collectibles-files/` (2 444 emotes, 5 128 icônes, 874 skins et 173 champions datés). Emotes et icônes : **patch d'ajout, pas de sortie** (T20, « Date added »), `data/collectible-patches.json`, tenu par la synchro (`undated` à la main, §10.4), même synchro, sources et limites dans `docs/catalogue.md` §10. Équipes esport par ID : `data/esports-teams.json` ; skins annoncés par patch : `data/skin-releases.json`. **Ne pas utiliser** le wiki officiel (son robots.txt nous refuse) ni Meraki (ses dates en viennent) |
| Objets (T22) | Mode « Items » : 712 objets actuels et supprimés, une carte par nom, dans le même manifeste (`item`). Historique par ID `data/item-history.json` (316 archives Data Dragon `item.json`, 3.6 → 16.23, tenu par la synchro), règles relues à la main `data/item-rules.json` (renommages, exclusions, modes imposés) : `docs/catalogue.md` §11. ARAM et ARAM: Mayhem confondus (une seule carte Data Dragon) ; modes actuels du filtre : `CURRENT_ITEM_MODES` (`src/catalog/itemModes.ts`), à revoir quand Riot ouvre ou ferme un mode |
| CI et Cloudflare | `.github/workflows/ci.yml` (contrôles) et `catalog.yml` (catalogue, T14). **Production en ligne** : Worker `lol-skins`, https://lol-skins.bluestarz.workers.dev (`noindex`), déployé par Cloudflare Workers Builds **à chaque push sur `main`**. Staging : `wrangler dev --env staging` (local). Enregistrement Riot **soumis le 29/11**, en revue (`docs/policy.md` §1) |

## Commandes

```bash
source ~/.nvm/nvm.sh && nvm use 22   # Node 22 (la machine est en 24 par défaut)
pnpm install --frozen-lockfile
pnpm dev                    # Vite, http://localhost:5173
pnpm check                  # lint + typecheck + test + catalog:validate + catalog:check-families + build + e2e
pnpm lint                   # ESLint, 0 avertissement
pnpm typecheck              # tsc -b (strict)
pnpm test                   # Vitest, couverture ≥ 90 % du domaine
pnpm e2e                    # Playwright (desktop-1440, mobile-360, webkit-mobile @smoke) sur `pnpm preview`
pnpm e2e:prod               # parcours @smoke sur la production (E2E_BASE_URL, catalogue publié)
pnpm recette:visual         # planches maquette / application (reports/recette-visuelle/, réseau requis)
pnpm catalog:sync           # scripts/sync-catalog.ts → public/catalog/<version>/
pnpm catalog:validate       # schémas, unicité, une base par champion, écarts vs précédent
pnpm catalog:check-families # 107 familles cibles (data/target-families.json)
pnpm build                  # dist/ statique
pnpm cf:check               # wrangler deploy --dry-run (production lol-skins, staging)
pnpm cf:staging             # staging local : wrangler dev --env staging sur dist/ (port 8787, sans identifiants)
pnpm catalog:pipeline plan  # T14 : synchro + décision (publish | catch-up | none | fail), --prod-url, --cache
pnpm catalog:smoke --url <site> [--expect-repo] [--wait 900]   # contrôle d'un site servi
pnpm catalog:rollback --reason "…"                             # rebascule vers previous (historique git)
pnpm policy:check          # veille des mentions Riot (réseau) : dates, mentions, citations de docs/policy.md
pnpm catalog:rehearsal [--e2e]  # répétition complète sur staging local → reports/catalog-rehearsal.md
```

Déploiement : un push sur `main` **est** un déploiement de production (Workers Builds). Checklist et contrôles après déploiement : `docs/mise-en-ligne.md`.

Node LTS (22.x), pnpm, versions verrouillées dans `package.json` et `pnpm-lock.yaml`.

## Architecture

```
src/
  domain/        # pur TS, sans React : modèles, invariants, règles de classement
    model.ts     # Champion, Skin, Family, Catalog, Draft
    scope.ts     # eligibleKeys(mode, scope), draftKey(mode, scope) canonique
    ranking.ts   # place, unrank, reorderTier, deleteTier, undo stack, dedupe
    migrate.ts   # migration de brouillon (schéma, changement de catalogue)
    search.ts    # normalisation accents/casse/ponctuation ("KDA" = "K/DA")
  catalog/       # schéma zod du catalogue publié (schema.ts), URL des images
  data/
    modeCatalog.ts  # catalogue d'un mode : skins + emotes, icônes ou dates (T19)
    catalog.ts   # chargement de public/catalog/current.json puis du catalogue désigné
    storage.ts   # localStorage (`league-of-skins:v1`) avec gestion d'erreur explicite
  editor/        # éditeur : Card, TierRow, Pool, PoolToolbar, ScopeBar, SkinPicker, MoveDialog, TierMenu, ResetDialog, draftStore, history
  selector/      # sélecteurs Skin Lines, Single, Selected, Rarity
  components/    # Header, Footer, ThemeToggle, SaveStatus, ModeCard, Dialog
  export/        # export en image (T16) : model, layout, pdf (purs, testés) ; render (canvas, chargé à la demande)
  pages/, app/   # routes : /, /select/:mode, /edit/:mode/:scope?
  ui/
    los.css      # CSS de la maquette, repris tel quel (classes .los-*), jetons sur :root et [data-theme]
    app.css      # ajouts de l'application (dialogues natifs, glisser-déposer, mouvement réduit)
  theme/         # thème (clé séparée `league-of-skins:theme`, lue par le script inline d'index.html)
scripts/
  catalog/       # sync, build, validate, families, reconcile ; pipeline, proposals, scenarios (T14)
  catalog-pipeline.ts, catalog-rehearsal.ts   # étapes du workflow Catalog, répétition (T14)
public/catalog/  # catalogues construits, versionnés, + current.json (pointeur)
tests/e2e/       # Playwright (catalogue figé servi par défaut, E2E_CATALOG=live, E2E_BASE_URL)
tests/fixtures/  # catalogue 16.23.1 figé (domaine, E2E, contrôles T06)
worker/          # script des pages HTML : vrai 404 hors des routes de src/app/knownRoute.ts (T15) ; fichiers statiques servis sans lui
public/          # _headers (noindex jusqu'à l'approbation Riot), robots.txt, sitemap.xml, riot.txt (vérification du domaine, à garder)
```

Règles :
- `domain/` n'importe rien de `ui/` ni de `data/`. C'est le prototype (méthodes `eligible`, `newDraft`, `placeCard`, `dedupe`, `poolVals`) traduit en TS pur avec tests. Les règles et décisions sont dans `docs/regles.md`.
- L'interface reprend le balisage et les classes de la maquette. Un écart visuel n'est accepté que s'il est justifié dans `design/claude/design.md` (« Mise en œuvre »).
- Clé de carte : `championId` en mode `best`, ID de l'objet en modes `emotes` et `icons` (0 est valide), empreinte du nom de groupe en mode `items` (T22, ne jamais en changer le calcul : les brouillons en dépendent), `skinId` ailleurs. Réserve = éligibles − classés, toujours calculée, jamais stockée.
- Brouillon : identifiants seulement, jamais d'image ni de nom.
- Glisser-déposer : `@dnd-kit/core` + `@dnd-kit/sortable` (pointeur, tactile avec délai d'activation, clavier). Le menu « Move to… » reste le chemin garanti au clavier et au tactile. Trois protections à garder (retour du 01/12, page qui remonte seule après l'erreur React 185) : pas d'ancrage du défilement pendant un glisser (`app.css`), pas de retour dans un conteneur quitté si le pointeur n'a pas bougé (`isBounce`, `dnd.ts`), et `patches/@dnd-kit__utilities@3.2.2.patch`, qui arrête le minuteur de défilement quand l'éditeur disparaît (à reporter si dnd-kit change de version).
- Images : `loading` (portrait 308×560) dans les rangs et la réserve, recadrage `splash` dans le sélecteur. `<img loading="lazy" decoding="async">` dans une boîte à ratio fixe ; `onError` → carte de remplacement nommée.

## Hypothèses prises (réversibles)

1. Clé de brouillon `mode:scopeTrié` (`multi:Fizz+Swain`). La première ouverture d'une sélection inédite reprend rangs et placements communs depuis la **dernière** sélection du même mode.
2. « Reset » vide les rangs mais garde les rangs eux-mêmes, le titre et les choix de skin (annulable).
3. Undo = pile de 30 états par brouillon, gardée pour la session (revenir sur un brouillon retrouve son historique). Redo au clavier seulement (T11).
4. Un clic sur une carte ouvre le sélecteur de skin en mode `best`, et « Move to… » dans les autres modes. Le bouton ✥ de la carte (survol) ouvre toujours « Move to… ».
5. Le compteur « Most skins » inclut la base, pas les chromas.
5 bis. **Décidé le 27/11** : une famille apparaît dans le sélecteur si elle couvre ≥ 6 champions distincts. K/DA est toujours affiché. La liste est recalculée à chaque patch et contrôlée par `data/target-families.json` (107 familles mesurées en T06, voir `docs/familles-cibles.md`).
6. Sur mobile (< 700 px), les dialogues deviennent des panneaux bas. Le glisser tactile passe par dnd-kit (appui long de 500 ms, doigt immobile, depuis le 29/11 : à 200 ms un défilement devenait un glisser) ; « Move to… » reste le chemin garanti.
7. Thème : préférence système au premier accès, puis choix manuel persisté sous sa **propre clé** `league-of-skins:theme` (T11 D1 : le script inline d'`index.html` la lit avant le premier rendu, sans analyser les brouillons).
8. Les illustrations du canvas sont des emplacements nommés, sans réseau dans le sandbox Design. Rien n'a été dessiné d'après les splash arts.
9 bis. **Ajouté le 27/11** : 6ᵉ mode « Skin Rarity » (raretés cochées, bases exclues) et tri « Rarity » dans la réserve de tous les modes. Rareté lue dans CommunityDragon (`rarity`). Ordre supposé : Transcendent > Exalted > Ultimate > Mythic > Legendary > Epic > Rare > Standard.
10. **Refonte visuelle du 27/11** (`design/claude/LEAGUE OF SKINS.html`, résumée dans `design/claude/design.md`) : palette bleu nuit, or et cyan ; accueil avec grande carte Best Skin per Champion et grille 2 × 2 ; emplacement fantôme cyan au glisser ; galerie de skins avec aperçu. Le nom du site est rendu en Inter 700 comme dans la maquette (Cinzel y est déclarée mais écrasée).
11. **Icônes de rareté** : fichiers officiels CommunityDragon 16.23 dans `src/assets/rarity/` (T08). Le masque des bases est dessiné en SVG, Rare et Standard n'ont pas d'icône.
9. Les 41 entrées « Classic » (IDs ≥ 60 000 000, `project_jade`) sont exclues jusqu'à décision.
13. **Ajouté le 29/11** : l'année d'une réédition (« Prestige K/DA Kai'Sa (2022) ») s'affiche en pastille en bas à droite de l'illustration (cartes, galerie, image exportée) ; le nom visible s'en passe, le nom accessible et l'infobulle la gardent (`splitYear`, `src/editor/cardText.ts`).
12. **Ajouté le 29/11** : filtre « Gender » de la réserve. Le genre vient d'une table tenue à la main (`src/catalog/genders.ts`, pronoms des biographies Riot) : un champion absent de la table (sans genre, incertain ou nouveau) apparaît dans les deux cas. Ajouter chaque nouveau champion à la table.

## Ordre de travail

Voir `tasks/README.md`. Une tâche n'est cochée que si son livrable existe **et** a été vérifié par la commande indiquée.
