# Catalogue statique

Livrable de T05, consommé par T06 (familles et rareté), T07 (domaine), T09 (sélecteurs), T11 (migration), T12 (chargement) et T14 (automatisation). Il applique le contrat de `docs/regles.md` §2 et §3 (T01), et les écarts de `reports/gaps.md` (T02).

Le schéma exécutable est `src/catalog/schema.ts` (zod), partagé par les scripts et l'app. Une évolution du schéma met à jour ce document, ce fichier et `CATALOG_SCHEMA_VERSION`.

## 1. Fichiers

| Fichier | Rôle | Écrit par |
|---|---|---|
| `public/catalog/current.json` | Manifeste : la version publiée, son empreinte, le catalogue précédent. Le seul fichier non versionné | `pnpm catalog:sync`, en dernier |
| `public/catalog/{version}/catalog.json` | Catalogue d'une version Data Dragon (copie canonique, lue par les scripts) | `pnpm catalog:sync` |
| `public/catalog-files/{empreinte}.json` | Même contenu, octet pour octet, sous un nom dérivé de `contentHash` (16 premiers caractères hexadécimaux) : c'est la copie que charge l'application (T12). La copie courante et celle de `previous` sont gardées, les autres sont supprimées | `pnpm catalog:sync`, avant le manifeste |
| `reports/sync-{version}.json` | Journal de la dernière synchro de cette version : statut, sources, totaux, exclusions, images, couverture des familles, durées, écarts | `pnpm catalog:sync`, à chaque passage, même en échec |
| `reports/reconcile-{version}.json` | Rapprochement rareté et familles (T06, `docs/familles-cibles.md` §5) | `pnpm catalog:sync`, après la construction |
| `scripts/overrides.json` | Correctifs sourcés (§6) | à la main, par PR |
| `scripts/family-map.json` | Table canonique des familles (T06) | à la main, par PR |
| `data/target-families.json` | Liste cible des familles proposées (T06) | à la main |
| `reports/families-diff.md` | Calcul contre liste cible | `pnpm catalog:check-families` |

Les catalogues sont générés **et versionnés dans git** : la CI et le build n'appellent jamais le réseau. Les anciennes versions restent archivées pour le retour arrière (T14).

Cache (`public/_headers`, T12) : `/catalog/*` (dont `current.json`) est servi avec `Cache-Control: public, max-age=0, must-revalidate`, car un catalogue versionné **n'est pas immuable** (T06 l'enrichit sans changer de version, T14 republie au même chemin quand `contentHash` change). `/catalog-files/*` est servi avec `public, max-age=31536000, immutable` : le nom change avec le contenu. Le préfixe est distinct exprès : deux règles qui se recoupent cumuleraient leurs `Cache-Control`. Une visite suivante ne coûte que la revalidation de `current.json` (quelques centaines d'octets).

## 2. Schéma

### 2.1 `current.json`

| Champ | Type | Sens |
|---|---|---|
| `schemaVersion` | `2` | Version du schéma (2 depuis T06 : rareté et familles) |
| `version` | `"16.23.1"` | Version Data Dragon figée (`versions[0]` au moment de la synchro, ou `--version`) |
| `cdragonPatch` | `"16.23"` | Patch CommunityDragon lu, déduit par `major.minor` (gaps G09) |
| `locale` | `"en_US"` | Locale Data Dragon (l'UI est en anglais) |
| `syncedAt` | ISO 8601 | Date de publication. **Hors empreinte** |
| `contentHash` | `sha256-…` | Empreinte du catalogue désigné (§4) |
| `path` | `/catalog-files/0cf65bb385675065.json` | Copie à empreinte servie à l'application (`catalogFilePath(contentHash)`, T12) |
| `totals` | `{ champions, skins, bases, lines }` | Contrôle rapide ; `skins` compte toutes les entrées, bases comprises ; `lines` = gammes proposées (`listed`). L'accueil et le pied de page lisent ces chiffres sans charger le catalogue (T12) |
| `familiesCoverage` | `{ mapValidatedAt, mapPatch, namesVerified, nonBaseSkins, mappedSkins, coverage, unknownLines }` | Fraîcheur de la table des familles et part des skins hors base dont toutes les lignes sont connues (`docs/familles-cibles.md` §5). **Hors empreinte** |
| `previous` | `{ version, contentHash }` ou `null` | Catalogue servi juste avant celui-ci, **même à version égale** (gammes en retard) : cible du retour arrière (T14). Sa copie à empreinte est gardée |

### 2.2 `catalog.json`

Clés de premier niveau : `schemaVersion`, `version`, `cdragonPatch`, `locale`, `contentHash`, `champions`, `skins`, `families`. Les tableaux sont triés par `id` croissant (numérique, ou par point de code pour `families`), une entrée par ligne (diffs lisibles d'un patch à l'autre).

`champions[]` :

| Champ | Type | Sens |
|---|---|---|
| `id` | entier, 1–999 | `key` numérique de Data Dragon : l'identifiant du champion partout (T01 D1) |
| `alias` | `[A-Za-z0-9]+` | `id` texte de Data Dragon (`MonkeyKing`), nom des fichiers d'image. Jamais affiché |
| `name` | texte | Nom affiché (« Wukong ») |

`skins[]` : une entrée par carte du mode Full Collection.

| Champ | Type | Sens |
|---|---|---|
| `id` | entier ≥ 1000 | `skinId` Data Dragon converti en entier (gaps G04) |
| `championId` | entier | `champions[].id` |
| `num` | entier ≥ 0 | Numéro Data Dragon, **à trous** (gaps G03). Seule source des URL d'image |
| `name` | texte | Nom Data Dragon ; `"Base skin"` pour la base (Data Dragon dit `default`, gaps G02) |
| `isBase` | booléen | `num === 0` |
| `rarityId` | `transcendent` … `standard`, ou `null` | Rareté CommunityDragon (§7). `null` pour une base, ou pour une valeur inconnue (rapport) |
| `familyIds` | `string[]` | Familles du skin, triées par point de code, sans doublon. `[]` pour une base |
| `imageAlias` | `{ loading?, splash? }`, optionnel | Alias de fichier corrigé pour une image précise (§6). Absent dans presque tous les cas |

`families[]` : **toutes** les familles connues (202 en 16.23), proposées ou non (T01 D10). Règles et table : `docs/familles-cibles.md`.

| Champ | Type | Sens |
|---|---|---|
| `id` | `[a-z0-9]+(-[a-z0-9]+)*` | Identifiant figé de `scripts/family-map.json`, segment des clés de brouillon `lines:` |
| `name` | texte | Nom affiché |
| `skinCount` | entier | Skins hors base, après union des lignes de la famille |
| `championCount` | entier | Champions distincts de ces skins |
| `pinned` | booléen | Toujours proposée (K/DA) |
| `listed` | booléen | `championCount >= 6 \|\| pinned` (`FAMILY_THRESHOLD`) : proposée dans le sélecteur Skin Lines |

### 2.3 Images

Une seule fonction : `imageUrl(champion, skin, kind)` dans `src/catalog/images.ts`.

```text
https://ddragon.leagueoflegends.com/cdn/img/champion/{kind}/{imageAlias[kind] ?? alias}_{num}.jpg
kind = loading (cartes, rangs, réserve) | splash (accueil, galerie)
```

Les URL ne sont pas stockées : 4 280 chaînes presque identiques alourdiraient le fichier pour rien. Les images sont liées en direct, sans recompression (`docs/policy.md` Q1), et elles ne sont pas versionnées (gaps G05).

## 3. Périmètre et invariants

Inclus : chaque entrée de `data[*].skins[]` de `championFull.json` (`en_US`, version figée), sauf :

| Exclusion | Critère | 16.23.1 |
|---|---|---:|
| Chromas | l'entrée porte `parentSkin` | 7 142 |
| Paliers internes (T01 D3) | l'ID figure dans `questSkinInfo.tiers` d'un **autre** skin de CommunityDragon `skins.json` | 5 |
| Entrées CommunityDragon seules (T01 D4) | absentes de Data Dragon : jamais lues | 41 |

Résultat en 16.23.1 : 173 champions, **2 140 entrées** (173 bases + 1 967 skins), identiques à la fixture T01.

`validateCatalog` (`scripts/catalog/validate.ts`) refuse le catalogue si l'une de ces règles est fausse :

1. schéma strict (aucun champ inconnu, types et bornes ci-dessus) ;
2. `champions[].id`, `champions[].alias` et `skins[].id` uniques ; `(championId, num)` unique ;
3. espaces de clés disjoints : `0 < championId < 1000 ≤ skinId` (T01 §3) ;
4. chaque skin désigne un champion existant ;
5. exactement une base par champion, `isBase ⇔ num === 0`, base nommée « Base skin » ;
6. tableaux triés par `id` croissant ;
7. `contentHash` égal à l'empreinte recalculée (§4) ;
7 bis. (T06) familles uniques et triées ; `familyIds` connus, triés, sans doublon ; bases sans rareté ni famille ; `skinCount`, `championCount` et `listed` recalculés depuis les skins ;
8. par rapport au catalogue publié : aucun champion disparu, baisse des entrées **≤ 1 %** (`MAX_SHRINK`) ;
9. à version égale, mêmes totaux, mêmes IDs Swain et Fizz, mêmes comptes par rareté (`totals.byRarity`) et même nombre de familles connues et proposées (`details.families`) que la fixture T01 `reports/rules-examples.json` (point de départ du ticket, gaps G01).

Signalés sans bloquer : `skinId ≠ championId × 1000 + num` (relation vérifiée, jamais utilisée pour déduire, T01 §3), entrées disparues sous le seuil, version antérieure au catalogue publié, correctif devenu inutile.

La synchro vérifie en plus que ses entrées, la rareté et les familles de chaque skin, et les compteurs de chaque famille sont exactement ceux de l'implémentation de référence T01 (`buildCatalog` de `scripts/rules-examples.mjs`, avec la même table).

## 4. Empreinte

`contentHash = "sha256-" + hex(SHA-256(JSON canonique du catalogue sans contentHash))`.

JSON canonique (`scripts/catalog/canonical-json.ts`) : clés d'objet triées par point de code à toute profondeur, aucun blanc, propriétés `undefined` omises ; NaN, Infinity et objets non simples refusés. L'empreinte ne dépend donc ni de l'ordre des clés, ni de la mise en forme, ni de `syncedAt`.

## 5. Synchronisation

```sh
pnpm catalog:sync                      # fige versions[0]
pnpm catalog:sync --version 16.23.1    # version explicite
pnpm catalog:sync --cache .cache/dd    # réutilise les JSON déjà téléchargés (jamais versions.json)
pnpm catalog:validate                  # hors ligne
pnpm catalog:validate --images 40      # + HEAD sur 40 entrées (Swain, Fizz, correctifs, puis réparties)
pnpm catalog:check-families            # hors ligne : familles proposées contre data/target-families.json
pnpm catalog:sync --scenario drop-skin:50011,skinlines-503   # T14 : répétition (sources transformées, §9)
```

Étapes de `syncCatalog` (`scripts/catalog/sync.ts`) :

1. **Version** : `versions.json`, puis `versions[0]` ou `--version`, qui doit y figurer. `cdragonPatch = major.minor`.
2. **Sources** : `championFull.json` et `champion.json` (même version et même liste de champions, sinon échec) ; CommunityDragon `{patch}/…/skins.json`, au chemin explicite, jamais `latest` : un patch absent fait échouer la synchro (gaps G09). CommunityDragon `{patch}/…/skinlines.json` (noms des lignes) : s'il manque, la synchro continue avec les noms de la table et `familiesCoverage.namesVerified: false` (T06 étape 5). Jamais `data/*/mode/` (gaps G06). `championFull.json` tient tous les skins en une requête, au lieu de 173 fiches.
3. **Construction** : entrées retenues (§3), `id` en entier, base « Base skin », correctifs appliqués, rareté et familles (`scripts/catalog/families.ts`), tri, empreinte. Écrit `reports/reconcile-{version}.json`.
4. **Validation** (§3) contre le catalogue publié et la fixture T01, puis **garde des familles** (T14) contre `data/target-families.json` : une famille attendue absente ou sous le seuil (écart non documenté) fait échouer ; une famille qui franchit le seuil hors liste avertit (proposée par PR). Ensuite seulement : contenu identique → `unchanged` ; empreinte inscrite dans `data/catalog-rejected.json` → `rejected`. Ces deux issues s'arrêtent **avant les images**.
5. **Images** : un HEAD sur **chaque** URL (loading et splash, plus l'URL standard de chaque correctif pour repérer ceux qui sont devenus inutiles), soit 4 287 requêtes en 16.23.1, environ 1 à 5 minutes. Seul un 200 est accepté.
6. **Publication** : catalogue, copie à empreinte, puis `current.json`, chacun écrit dans un fichier temporaire puis renommé.

Réseau (`scripts/catalog/net.ts`) : 6 requêtes simultanées, délai d'attente de 30 s, 4 tentatives avec reprise exponentielle (0,5 s, 1 s, 2 s) sur erreur réseau, 408, 429 et 5xx. Un 403 ou un 404 est définitif. Agent `league-of-skins-catalog/1.0`, aucune donnée personnelle.

Garanties :

- **Échec sans effet** : la moindre erreur (source, image, validation) écrit `reports/sync-{version}.json` avec `status: "failed"` et ses `errors`, sort en code 1, et ne touche pas `public/catalog/`.
- **Idempotence** : même version, même contenu et même `familiesCoverage` donnent `status: "unchanged"`, sans réécriture (pas de `syncedAt` neuf, pas de diff git) et sans requête d'image. Seuls les journaux sont réécrits. Même contenu mais `skinlines.json` indisponible : `unchanged` aussi, l'état vérifié publié est gardé (le bandeau de repli ne clignote pas d'un passage à l'autre).
- **Changement de schéma** : un catalogue publié sous un schéma antérieur (v1 avant T06) est lu sans validation stricte, pour la comparaison et la chaîne `previous`, puis remplacé. `catalog:validate` le refuse tant qu'il n'est pas resynchronisé.
- **Retour arrière** : chaque publication garde le catalogue qu'elle remplace dans `previous` (même à version égale) et sa copie à empreinte sur disque ; les catalogues par version restent archivés. Une empreinte retirée par un retour arrière n'est jamais republiée (`rejected`, §9).

## 6. Correctifs sourcés (`scripts/overrides.json`)

Un écart prouvé dans `reports/gaps.md` se corrige ici, jamais dans les données ni par une règle de calcul.

```json
{
  "imageAlias": [
    { "skinId": 9009, "kind": "loading", "alias": "FiddleSticks", "source": "reports/gaps.md#g11" }
  ]
}
```

- `imageAlias` : la casse réelle du fichier d'image d'un skin, pour un type d'image (gaps G11 : 7 images de Fiddlesticks n'existent qu'en `FiddleSticks`). Le correctif est recopié dans `skins[].imageAlias`.
- Un correctif qui vise un skin hors catalogue, ou un doublon, fait échouer la synchro. Un correctif devenu inutile (URL standard en 200) est signalé.
- Une image en échec sans correctif fait échouer la synchro : il faut trouver le vrai fichier, le prouver, puis ajouter le correctif. On ne devine jamais la casse.

## 7. Raretés (T06)

`rarityId` vient de CommunityDragon `skins.json` → `rarity`, par le même adaptateur que les familles. Correspondance (`RARITIES` dans `src/catalog/schema.ts`, ordre d'affichage de `docs/regles.md` §4) :

| Source | `rarityId` | Libellé UI |
|---|---|---|
| `kTranscendent` | `transcendent` | Transcendent |
| `kExalted` | `exalted` | Exalted |
| `kUltimate` | `ultimate` | Ultimate |
| `kMythic` | `mythic` | Mythic |
| `kLegendary` | `legendary` | Legendary |
| `kEpic` | `epic` | Epic |
| `kRare` | `rare` | Rare |
| `kNoRarity` | `standard` | Standard |

Une base a `rarityId: null`. Une valeur inconnue donne `null` et une entrée de rapport, jamais une supposition (T01 D6). En 16.23.1 : aucune valeur inconnue, et les comptes de la fixture T01 sont retrouvés (mythic 173, epic 1 006…).

## 8. Ce que les tickets suivants reprennent

- **T06** (fait) : `rarityId`, `familyIds`, `families[]` et `familiesCoverage`, schéma 2, catalogue régénéré (44 Ko en gzip).
- **T07** : `Catalog`, `Champion` et `Skin` viennent de `src/catalog/schema.ts`.
- **T12** (fait) : `current.json` (préchargé par `index.html`, et embarqué au build comme valeur initiale), puis la copie à empreinte `immutable` (44 Ko en gzip) seulement dans l'éditeur et les sélecteurs ; l'accueil n'en charge aucune. Mesures : `reports/perf.md`.
- **T14** (fait) : publication automatique, §9.

## 9. Publication automatique (T14)

Workflow `.github/workflows/catalog.yml`, étapes dans `scripts/catalog-pipeline.ts` (`plan`, `smoke`, `rollback`, `propose-families`) et logique testée dans `scripts/catalog/pipeline.ts`, `proposals.ts` et `scenarios.ts`.

### 9.1 Où vit la production

Production = Worker `lol-skins` (https://lol-skins.bluestarz.workers.dev, `noindex` jusqu'à T15), construit et déployé par **Cloudflare Workers Builds à chaque push sur `main`**. Le catalogue étant versionné dans git (§1), publier un catalogue revient à le commiter sur `main` ; l'historique git est aussi l'archive du retour arrière.

### 9.2 Un passage

Déclencheurs : `schedule` toutes les 6 heures, `workflow_dispatch`, et un push sur `main` qui touche `scripts/family-map.json`, `scripts/overrides.json` ou `data/target-families.json` (fusion d'une PR de familles). `concurrency: catalog-publish`, jamais annulé en cours.

0. **Veille Riot** (`pnpm policy:check`, `docs/policy.md` §7) : une dérive des mentions ou des politiques arrête le passage avant toute synchro, avec l'issue `catalog-sync`.
1. **Plan** : synchro (§5) avec un cache propre au passage, lecture de `current.json` en production, décision `decide()` :

   | Synchro | Production | Action |
   |---|---|---|
   | `failed` | — | `fail` : rien n'est publié, la production reste servie, issue |
   | `published` | — | `publish` |
   | `unchanged` ou `rejected` | sert l'empreinte de `main` | `none` (cas courant : aucune image interrogée, une minute) |
   | `unchanged` ou `rejected` | autre empreinte depuis plus de 30 min | `catch-up` (déploiement manqué) |
   | `unchanged` ou `rejected` | injoignable | `none`, avec avertissement |

2. **Porte** (`publish`, `catch-up`) : `catalog:validate`, `catalog:check-families`, tests unitaires, build, **staging local** `wrangler dev --env staging` (configuration du Worker et `_headers` de Cloudflare, sans identifiants), `smoke` (manifeste et catalogue au schéma, empreinte recalculée, totaux, `/` et `/edit/full`, `Cache-Control`, `noindex`), puis les E2E `@smoke` (desktop, mobile, WebKit) **sur le catalogue réel** servi par ce staging (`E2E_BASE_URL`, `E2E_CATALOG=live`). Avec les secrets Cloudflare : déploiement et contrôle de `lol-skins-staging` en plus.
3. **Production** : commit `chore(catalog): publish <version> (<empreinte>)` par `github-actions[bot]` (catalogue, copie à empreinte, `reports/families-diff.md`, journaux de synchro et de rapprochement), push avec reprise, puis attente jusqu'à ce que la production serve la nouvelle empreinte (15 min au plus) et `smoke`. `catch-up` : `wrangler deploy` si les secrets existent, sinon échec explicite (relancer le build dans Cloudflare).
4. **Bilan** : résumé du passage dans la page du run. Succès → l'issue `catalog-sync` ouverte est fermée. Échec → journal en artefact (30 jours), issue `catalog-sync` ouverte ou complétée d'un commentaire. Le passage suivant réessaie, avec les mêmes entrées, la même sortie et la même empreinte.

`dry_run` exécute tout sauf le commit, la PR et l'issue.

### 9.3 Nouveaux skins, nouvelles gammes

- **Nouveaux skins et champions** : publiés sans saisie. Ils arrivent dans la réserve des brouillons concernés (`src/domain/migrate.ts`) ; compteurs et seuils sont recalculés.
- **Gammes en retard** (`skinLines` encore vide dans CommunityDragon) : le skin est publié sans famille, puis rattaché au passage suivant, à version égale (`previous` = le catalogue sans gamme).
- **Ligne CommunityDragon inconnue** de `scripts/family-map.json` : ses skins sont publiés tout de suite sans cette famille (couverture < 1, avertissement), et le job `families-pr` ouvre ou met à jour la PR de la branche glissante `bot/catalog-families` :
  - même nom de base qu'une famille (`baseName` : sans accents, casse, sous-titre, année, saison, chiffre romain ni numéro, comparé au nom de la famille et aux noms de ses lignes) → la ligne est ajoutée aux `lines` de cette famille ;
  - sinon → nouvelle famille au nom de `skinlines.json`, identifiant proposé (`slugify`, suffixé de la ligne en cas de collision), à confirmer avant fusion : c'est une clé de brouillon ;
  - toute famille proposée (≥ 6 champions) absente de `data/target-families.json` y est ajoutée dans la même PR.

  La PR porte la table, la liste, le catalogue resynchronisé et `reports/families-diff.md` : ses contrôles (validation, familles, tests unitaires) tournent dans le job, car une PR ouverte par `GITHUB_TOKEN` ne déclenche pas la CI. Sa fusion déclenche une publication. Une PR non relue ne bloque rien.
- **Garde-fous** : une famille attendue qui disparaît ou passe sous le seuil bloque la publication (§5, étape 4).

### 9.4 Retour arrière

`workflow_dispatch` avec `rollback = true` et une raison : `rollbackCatalog` cherche dans l'historique de `current.json` le commit qui publiait `previous`, remet `public/catalog/` et `public/catalog-files/` à l'octet près (objets git lus tels quels, sans conversion de fin de ligne), inscrit l'empreinte retirée dans `data/catalog-rejected.json`, puis : validation, build, staging local et `smoke`, commit `revert(catalog): …`, attente et contrôle de la production. Le passage planifié suivant reconstruit la même empreinte et s'arrête en `rejected`. Pour la republier une fois la source corrigée : retirer l'entrée de `data/catalog-rejected.json` par une PR.

### 9.5 Répétition

`pnpm catalog:rehearsal [--e2e]` (et `workflow_dispatch` avec `rehearsal = true`) rejoue toute la chaîne dans une copie isolée, sur les vraies sources transformées par les scénarios (`drop-skin`, `strip-lines`, `drop-base`, `skinlines-503`), avec un staging local par étape : départ, patch avec gammes en retard, rattachement, passage sans changement (E10 : deux déploiements puis zéro), jeu invalide (E7), `skinlines.json` en 503 (E6), retour arrière, passage retiré. Compte rendu : `reports/catalog-rehearsal.md`.

### 9.6 Réglages du dépôt

| Réglage | Où | Requis |
|---|---|---|
| « Read and write permissions » et « Allow GitHub Actions to create and approve pull requests » | Settings → Actions → General → Workflow permissions | Oui (commit du catalogue, PR des familles, issues) |
| Pas de protection de `main` qui refuse le push de `github-actions[bot]` | Settings → Branches / Rulesets | Oui |
| Dépôt autorisé dans l'app GitHub « Cloudflare Workers and Pages », branche de production `main` | GitHub → Settings → Applications ; Cloudflare → lol-skins → Settings → Build | Oui : sans elle, un push ne déclenche aucun build (constaté le 29/11) |
| Variable `PRODUCTION_URL` | Settings → Secrets and variables → Actions → Variables | Non (défaut : https://lol-skins.bluestarz.workers.dev) |
| Secrets `CLOUDFLARE_API_TOKEN` (Workers Scripts : Edit) et `CLOUDFLARE_ACCOUNT_ID`, variable `STAGING_URL` | idem | Non : staging distant et rattrapage direct |
| Secret `CATALOG_BOT_TOKEN` (jeton à portée `contents` + `pull-requests`) | idem | Non : pour que les PR de familles déclenchent la CI |


## 10. Emotes, icônes d'invocateur et dates (T19, T20)

Fichiers à part du catalogue des skins : `public/collectibles/current.json` (revalidé) désigne trois copies à empreinte dans `public/collectibles-files/` (`immutable`). Schéma : `src/catalog/collectibles.ts`. L'éditeur ne télécharge que le fichier de son mode (gzip : emotes 58 Ko, icônes 81 Ko, dates 5 Ko).

### 10.1 Sources retenues et couverture (16.23, relevé du 01/12/2026)

| Donnée | Source | Emotes (2 444) | Icônes (5 128) |
|---|---|---|---|
| ID, nom anglais | CommunityDragon `summoner-emotes.json`, `summoner-icons.json` (patch figé) | toutes | toutes |
| Périmètre | Emotes : patch live, sans les gabarits sans nom ni les entrées que Riot marque « DO NOT TRANSLATE ». Icônes : présentes aussi dans `profileicon.json` (Data Dragon) | 8 entrées écartées | 5 129 communes, moins le « Placeholder Icon » 501. 29 icônes de Data Dragon n'ont pas de nom dans CommunityDragon : non importées |
| Illustration | CommunityDragon, même patch, CORS `*` (export en image) | 2 437, toutes en 200 ; les 7 emotes « Mastery » n'ont pas de chemin et s'affichent par leur nom | 5 128, toutes en 200 |
| Rareté | Icônes : code `riot` traduit par la table du client officiel (`rcp-fe-common-libs`, `summonerIconRarityInformationByTier`) : 0 sans rareté (Standard), 1 Rare, 2 Epic, 3 Legendary, 4 Mythic, 5 Ultimate, 6 Exalted, 7 Transcendent | **aucune** : tri et filtre masqués | 5 002 ; 126 inconnues, en dernier |
| Équipe esport | Icônes : champ `esportsTeam`, celui du regroupement « team » du client, moins `notTeams`. Emotes : table par ID | 618 | 1 299 |
| Patch d'ajout (T20) | Première apparition dans les archives patch par patch (§10.4). **Ce n'est pas une date de sortie** : tri « Date added » | 2 444 | 5 102 ; 26 sans date, en dernier |
| Date de sortie | **aucune source fiable** (§10.3) | 0 | 0 |

Les objets gagnés dans TFT font partie du périmètre : l'inventaire est commun et ils s'utilisent dans League of Legends. Aucun champ ne les distingue, et un dossier ou un mot du nom ne suffit pas pour les classer. CommunityDragon n'indique pas non plus quelles emotes sont déjà disponibles : « live » veut dire présentes dans le patch live.

### 10.2 Équipes (`data/esports-teams.json`)

- **`notTeams`** : valeurs d'`esportsTeam` qui ne sont pas des équipes (K/DA, Pentakill, True Damage, Heartsteel, sélections All-Star, « 2018 »). Toute **nouvelle** valeur du champ est acceptée : à relire à chaque saison.
- **`emotes`** : un ID → une équipe et sa source (`icon:<id>`, `name`, `name:LIGUE CODE`, `asset:LIGUE CODE` ou `logo`). Pour les emotes à code (« 2018 MSI RBE »), l'équipe figure dans le titre d'une icône du même événement **et** un logo de chaque code a été vérifié à l'œil. Le premier contrôle seul ne suffisait pas : il avait accepté SNG = Snake et RBE = Rebirth, faux tous les deux.
- Une nouvelle emote reste sans équipe, mais classable, tant que son ID n'est pas ajouté à la table. Sans preuve, pas d'équipe : c'est le cas de « LJL: FL » et de 11 emotes de 2025.
- Un push de ce fichier sur `main` relance le workflow.

### 10.3 Dates de sortie

| Objet | Source | Précision | Couverture |
|---|---|---|---|
| Skin hors base | Notes de patch de Riot, phrase « The following skins will be released in this patch » (`data/skin-releases.json`, 9.1 à 26.23) | Patch (« Patch 26.23 »). Le jour de publication des notes ne sert qu'au tri | 874 / 1 972 |
| Skin de base | Date du champion, `release-date` de Riot Universe | Jour | 173 / 173 |

- Rattachement par **égalité exacte** du nom normalisé. Une ligne qui cite plusieurs skins n'est retenue que si chacun est reconnu. Un skin cité par deux notes reste sans date (Viego Lunar Beast, 234001). Contrôle : sur 14 patchs et 79 skins, tous sont dans Data Dragon au patch annoncé et absents trois patchs avant.
- Limites : les notes antérieures à 9.1 et celles de 9.4 à 9.17 ne sont plus à leurs adresses, et certaines notes n'ont pas de liste. Les dates Universe des premiers champions (21/02/2009) sont antérieures au lancement public : c'est la date que Riot publie.
- **Sources écartées.** Le wiki officiel : son `robots.txt` refuse ClaudeBot, Claude-SearchBot, `?action=` et `api.php`. Meraki Analytics : ses dates de skins et de champions viennent de ce wiki (`pull_champions_wiki.py`). `yearReleased` (icônes) : une année seulement, souvent celle de l'ajout (« 2022 Spring LEC Icon » → 2021) et renseignée même pour un gabarit. La première apparition dans les données, un ID ou une position ne prouvent pas une sortie ; la première sert seulement de date d'**ajout** (§10.4).

### 10.4 Patch d'ajout des emotes et des icônes (T20, relevé du 01/12/2026)

Historique versionné : `data/collectible-patches.json`, tenu par `scripts/catalog/added.ts`. Un objet peut être ajouté aux fichiers du jeu avant d'être disponible (« 2022 - Split 1 » dès 11.24) : l'interface dit « Date added » et « Added in patch … », jamais « Release ».

| | Archives | Précision |
|---|---|---|
| Emotes | CommunityDragon `summoner-emotes.json`, de 7.11 (liste vide) à 16.23 | Patch. Fichier absent pour 11.7 et 13.3 : 14 emotes de 11.8 et 2 de 13.4 sont « in or before » |
| Icônes | Data Dragon `profileicon.json`, dernière version de chaque patch, de 3.6 à 16.23 | Patch. Les icônes déjà présentes en 3.6 sont « in or before patch 3.6 » |

- **Règles.** Un gabarit d'emote (sans nom, « DO NOT TRANSLATE » dans le nom, image `placeholder` ou `Templates`) ne compte pas : 5208 « K/DA Poro » était un « Mystery Emote » en 16.21, elle est datée de 16.22. Un « do_not_translate » dans le seul nom du fichier ne suffit pas : c'est le cas de vraies emotes (5200). Une archive qui perd plus de 5 % de ses objets est traitée comme manquante.
- **`undated`** (icônes, relu à la main) : 29 et 663 ont désigné un autre objet ; 549-552, 657-662, 1663-1670, 3162 et 3167-3171 ont d'abord eu une image provisoire. Sans date plutôt qu'une date fausse.
- **Contrôles.** Emotes renommées relues (fichier d'image comparé). Icônes antérieures à 8.24 : première image et image actuelle comparées (1 835 paires), les 230 moins ressemblantes (corrélation < 0,8) relues à l'œil. Titres de 4 936 icônes comparés à ceux de onze archives (8.24 à 16.12). Année du nom et année du patch : identiques pour 628 emotes sur 650 et 2 018 icônes sur 2 058. **Limites :** les images provisoires d'icônes ajoutées depuis 8.24 n'ont pas été cherchées ; pour certaines icônes d'équipe, le logo a changé entre-temps sans preuve de réattribution : elles gardent leur date.
- **Mise à jour.** La synchro relit le dernier patch lu (`scanned`) puis chaque patch manqué. Un patch enregistré ne change jamais. Un 404 est un trou ; toute autre erreur laisse l'historique du type intact, avec un avertissement. Même patch : aucune requête de plus.
- **Noms.** Les données disent 16.23, les notes de Riot 26.23 (2025 : 25.S1.1 à 25.S1.3, puis 25.04). `riotPatchName` (`src/catalog/patchName.ts`) convertit à l'affichage ; le tri compare les numéros des données.
- **Compatibilité.** Les fichiers de T19 étaient lus par un schéma strict : une page ouverte avant T20 peut refuser les nouveaux jusqu'au rechargement. Depuis T20, le site ignore les champs inconnus ; `catalog:validate` les refuse toujours.

### 10.5 Synchronisation

`pnpm catalog:sync` et le pipeline (T14) lancent `syncCollectibles` après le catalogue des skins. Une source en panne, ou qui perd plus de 5 % de ses objets, garde la version publiée de sa partie (avertissement). Rien ici ne bloque les skins. Une mise à jour de cette partie seule déclenche une publication. La note du patch courant est relevée une fois ; si elle n'existe pas encore, elle est recherchée au passage suivant. Seules les nouvelles illustrations sont contrôlées (HEAD). `pnpm catalog:validate` et le contrôle d'un site servi (`catalog:smoke`) couvrent les trois fichiers.

Le retour arrière du §9.4 ne concerne que le catalogue des skins. Pour les emotes, les icônes et les dates : annuler le commit fautif, puis corriger la table ou le script, sinon la synchro suivante republie la même version.

## 11. Objets du jeu (T22, relevé du 04/12/2026)

Mode « Items » : tous les objets du jeu, actuels et supprimés, une carte par objet.

### 11.1 Source et historique

- **Source.** Data Dragon `item.json` (en_US), dernière version de chaque patch : 316 archives, de 3.6 à 16.23. Image : `cdn/<version>/img/item/<id>.png` de la dernière version qui contenait l'objet, donc aussi pour un objet supprimé. Ni le wiki officiel (robots.txt) ni Meraki.
- **Modes.** Champ `maps` de chaque objet, à chaque patch. Avant 5.18, il ne liste que les exclusions : valeurs par défaut de `basic.maps`. Depuis 5.18, il est complet et `basic.maps` est périmé, donc ignoré. Correspondance carte → mode : `MAP_MODES` (`src/catalog/itemModes.ts`) ; 1 et 11 Summoner's Rift, 12 et 14 (Butcher's Bridge) ARAM, 30 Arena, 453 Classic Rift, puis les anciens modes (8 Dominion, 10 Twisted Treeline, 16 Dark Star, 18 Invasion, 19 Overcharge, 20 Odyssey, 21 Nexus Blitz, 33 Swarm, 35 Brawl). TFT (22) et les cartes inconnues sont ignorées.
- **Historique** `data/item-history.json`, tenu par `scripts/catalog/items.ts` : pour chaque ID, ses noms successifs, avec premier et dernier patch, dernière version et dernier patch dans chaque mode. Construit une fois depuis les 316 archives ; la synchro relit le dernier patch lu, puis chaque patch manqué (comme §10.4). Un 404 est un trou ; une autre erreur laisse l'historique intact et garde la liste publiée.

### 11.2 Une carte par objet

- **Regroupement par nom.** Infinity Edge a cinq IDs (Faille, Arena, Classic Rift, ARAM: Mayhem…) : une seule carte, avec tous ses modes. Le nom est d'abord nettoyé (`strip` : icône `%i:…%` des chefs-d'œuvre d'Ornn, suffixes « (Melee Only) », « (Trinket) », « (Showdown) »…, prix « 500 Silver Serpents »), puis comparé sans casse, sans « The » initial ni ponctuation.
- **Renommages** (`data/item-rules.json`, `aliases`) : relus un par un, seulement quand c'est le même objet (Ninja Tabi → Plated Steelcaps, Sunfire Cape → Sunfire Aegis, Navori Quickblades → Navori Flickerblades…). Un ID réattribué à un autre objet (3001 Abyssal Mask puis Evenshroud) donne deux cartes. Les objets de Classic Rift gardent leur ancien nom dans le jeu (« Ninja Tabi ») : ils rejoignent la carte du nom actuel.
- **Clé de carte** : empreinte FNV-1a (31 bits) du nom de groupe. Un renommage futur s'ajoute en `nouveau nom → nom de carte actuel` : la clé, donc les brouillons, ne changent pas. Deux groupes sur la même clé : la construction échoue.
- **Nom et image** : ceux de l'ID vu le plus récemment (à égalité, le plus petit ID, celui de la Faille).
- **Exclusions** (`exclude`) : entrées techniques, jamais un objet qu'un joueur a eu : quêtes et récompenses de quête, rappels, barres de vie, bons d'Arena, emplacements (« Legendary Fighter Item », « Stat Bonus », « Locked Weapon Slot »), plaques de tourelle, entrées de test, et trois IDs « Vanguard » sans prix ni description. Objets achetables, consommables, trinkets, objets de champion et évolutions restent.
- **Modes imposés** (`modes`) : Eye of the Herald (Faille), objets de Dark Star: Singularity, Siege Teleport (Nexus Siege). Les objets d'Arena (22xxxx) sans carte comptent pour Arena. Les objets de Classic Rift (77xxxx) ne comptent que pour Classic Rift : le fichier les marque aussi en ARAM pour une file temporaire.

### 11.3 Ce que publie le fichier

`public/collectibles-files/<empreinte>.json` (type `item`), désigné par `item` dans `public/collectibles/current.json`. Par objet : `item.modes` (dernier patch dans chaque mode), `item.now` (modes où il est proposé au patch du fichier), `item.last` (dernier patch dans un mode ; sans mode connu, dernier patch dans les fichiers), et `added` (premier patch ; « au plus tard » pour ceux déjà là en 3.6). 16.23 : **712 objets**, dont 380 proposés aujourd'hui (Faille 268, ARAM 234, Arena 210, Classic Rift 306) ; 13 sans mode connu (Lucky Urf Statue, Party Favor…), visibles seulement sans filtre de mode.

### 11.4 Limites

- ARAM et ARAM: Mayhem sont confondus : Data Dragon n'a qu'une carte (12) pour les deux.
- Les modes actuels du filtre (`CURRENT_ITEM_MODES`) sont écrits à la main : à revoir quand Riot ouvre ou ferme un mode.
- Un patch d'ajout est un ajout aux fichiers du jeu, pas une sortie (comme §10.4).
- Une nouvelle entrée technique entre dans la liste à la synchro suivante : l'ajouter à `exclude` quand elle apparaît.
