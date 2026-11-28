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
| `previous` | `{ version, contentHash }` ou `null` | Dernier catalogue publié d'une **autre** version (retour arrière T14) |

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
```

Étapes de `syncCatalog` (`scripts/catalog/sync.ts`) :

1. **Version** : `versions.json`, puis `versions[0]` ou `--version`, qui doit y figurer. `cdragonPatch = major.minor`.
2. **Sources** : `championFull.json` et `champion.json` (même version et même liste de champions, sinon échec) ; CommunityDragon `{patch}/…/skins.json`, au chemin explicite, jamais `latest` : un patch absent fait échouer la synchro (gaps G09). CommunityDragon `{patch}/…/skinlines.json` (noms des lignes) : s'il manque, la synchro continue avec les noms de la table et `familiesCoverage.namesVerified: false` (T06 étape 5). Jamais `data/*/mode/` (gaps G06). `championFull.json` tient tous les skins en une requête, au lieu de 173 fiches.
3. **Construction** : entrées retenues (§3), `id` en entier, base « Base skin », correctifs appliqués, rareté et familles (`scripts/catalog/families.ts`), tri, empreinte. Écrit `reports/reconcile-{version}.json`.
4. **Images** : un HEAD sur **chaque** URL (loading et splash, plus l'URL standard de chaque correctif pour repérer ceux qui sont devenus inutiles), soit 4 287 requêtes en 16.23.1, environ 5 minutes. Seul un 200 est accepté.
5. **Validation** (§3) contre le catalogue publié et la fixture T01.
6. **Publication** : catalogue puis `current.json`, chacun écrit dans un fichier temporaire puis renommé.

Réseau (`scripts/catalog/net.ts`) : 6 requêtes simultanées, délai d'attente de 30 s, 4 tentatives avec reprise exponentielle (0,5 s, 1 s, 2 s) sur erreur réseau, 408, 429 et 5xx. Un 403 ou un 404 est définitif. Agent `league-of-skins-catalog/1.0`, aucune donnée personnelle.

Garanties :

- **Échec sans effet** : la moindre erreur (source, image, validation) écrit `reports/sync-{version}.json` avec `status: "failed"` et ses `errors`, sort en code 1, et ne touche pas `public/catalog/`.
- **Idempotence** : même version, même contenu et même `familiesCoverage` donnent `status: "unchanged"`, sans réécriture (pas de `syncedAt` neuf, pas de diff git). Seuls les journaux sont réécrits.
- **Changement de schéma** : un catalogue publié sous un schéma antérieur (v1 avant T06) est lu sans validation stricte, pour la comparaison et la chaîne `previous`, puis remplacé. `catalog:validate` le refuse tant qu'il n'est pas resynchronisé.
- **Retour arrière** : une nouvelle version garde l'ancienne dans `previous` et sur disque. Une resynchro de la même version garde le `previous` existant.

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
- **T14** : `syncCatalog` est réutilisable tel quel. `status` vaut `unchanged` si rien n'a changé, et `previous` sert au retour arrière. Le journal se publie en artefact.
