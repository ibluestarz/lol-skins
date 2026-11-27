# Registre des écarts entre sources

Généré par `node scripts/probe-sources.ts`. Ne pas éditer à la main. Sources figées : Data Dragon `16.23.1`, CommunityDragon `16.23`. Les numéros `Gnn` sont stables : un écart résolu garde son numéro et passe en « résolu », un nouvel écart prend le numéro suivant. Les correctifs sourcés vont dans `scripts/overrides.json` (T05), jamais dans les données.

| # | Type | Écart | Suite |
|---|---|---|---|
| G01 | `input-missing` | Extrait de démo et prototype absents | Ouvert |
| G02 | `name-diverges` | Nom de la base : « default » contre nom du champion | Résolu (T05) |
| G03 | `num-holes` | Numéros de skin à trous | Résolu (T05) |
| G04 | `id-type` | IDs de skin en chaînes dans Data Dragon | Résolu (T05) |
| G05 | `unversioned-images` | Images Data Dragon non versionnées | T12 |
| G06 | `cd-only` | Entrées CommunityDragon seules : mode League Classic | Résolu (T05) |
| G07 | `kda-sublines` | K/DA ALL OUT et K/DA FIRESTARTER n’ont pas de ligne propre | Résolu (T06) |
| G08 | `legacy-source` | Legacy : deux sources en désaccord | Résolu (T06) |
| G09 | `version-mapping` | Correspondance de version Data Dragon → CommunityDragon | T14 |
| G10 | `ddragon-lag` | Data Dragon publié avec retard sur le patch | T14 |
| G11 | `image-case` | Nom de fichier d’image ≠ `id` du champion (casse) | Résolu (T05) |

## G01 — Extrait de démo et prototype absents

- **Constat :** Le ticket demande de « comparer avec l’extrait de démo », mais ni le prototype ni `data/catalog-import.json` ne sont dans le dépôt.
- **Preuve :** Comparaison faite contre la fixture T01 `reports/rules-examples.json` : Swain 11 et Fizz 14 entrées, mêmes IDs (contrôles ✔).
- **Suite :** Ouvert : l’import est toujours absent. T05 compare le catalogue à la fixture T01 (`pnpm catalog:validate` : 173 champions, 2 140 entrées, IDs Swain et Fizz) ; refaire la comparaison si l’import réapparaît.

## G02 — Nom de la base : « default » contre nom du champion

- **Constat :** Data Dragon nomme chaque base `default` (173 bases), CommunityDragon lui donne le nom du champion (« Swain »). Hors bases : 0 divergence de nom sur 1967 skins.
- **Preuve :** Swain : `50000` DD « default » / CD « Swain ». Voir `sample-swain-fizz.json` → `match.name`.
- **Suite :** Résolu (T05) : la base porte `isBase: true` et le nom « Base skin » (T01 §2) ; Data Dragon et CommunityDragon ne sont rapprochés que par l’ID (`scripts/catalog/build.ts`).

## G03 — Numéros de skin à trous

- **Constat :** 170 champions sur 173 ont des `num` non contigus. Sur les 6243 numéros sautés, 6103 sont portés par des chromas, 4 par des paliers exclus (T01 D3) et 136 ne sont attribués à aucune entrée.
- **Preuve :** Swain : 0, 1, 2, 3, 4, 11, 12, 21, 32, 33, 42 (manquent 5–10, 13–20, 22–31, 34–41) · Fizz : 0, 1, 2, 3, 4, 8, 9, 10, 14, 15, 16, 25, 26, 35 (manquent 5–7, 11–13, 17–24, 27–34)
- **Suite :** Résolu (T05) : `imageUrl` (`src/catalog/images.ts`) construit les URL depuis `num`, jamais depuis l’index dans `skins[]` ; test Vitest sur Swain (`Swain_42`).

## G04 — IDs de skin en chaînes dans Data Dragon

- **Constat :** 9287 des 9287 entrées `skins[]` de `championFull.json` ont un `id` de type chaîne (exemple de la doc Riot : mélange nombres et chaînes). CommunityDragon utilise des entiers.
- **Preuve :** `"id": "50000"` dans `champion/Swain.json` ; `"id": 50000` dans CommunityDragon.
- **Suite :** Résolu (T05) : `Number(id)` puis validation zod entier à la lecture de Data Dragon, avant toute jointure (`scripts/catalog/build.ts`).

## G05 — Images Data Dragon non versionnées

- **Constat :** Les URL `cdn/img/champion/loading/` et `splash/` ne contiennent pas de version : figer Data Dragon ne fige pas les illustrations. Riot peut remplacer une image (mise à jour visuelle) sans changer l’URL.
- **Preuve :** `https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Swain_32.jpg` (aucun segment 16.23.1).
- **Suite :** T12 : T05 lie les images en direct et sert `/catalog/*` en revalidation (`public/_headers`) ; cache court ou empreinte de contenu des images à trancher en T12 ; T15 : question Q1 (auto-hébergement), voir `docs/policy.md`.

## G06 — Entrées CommunityDragon seules : mode League Classic

- **Constat :** 41 entrées de `skins.json` n’existent pas dans le Data Dragon de base (IDs `60xxxxxx`, « Classic … »). Data Dragon les publie à part dans `data/en_US/mode/classic/` : 88 champions `Jade_*` qui reprennent les skins existants sous des IDs `60{championId}{num}`.
- **Preuve :** `Jade_Swain` et `Jade_Fizz` existent en mode classic et ne contiennent aucun skin absent du jeu de base.
- **Suite :** Résolu (T05) : la synchro ne lit que `data/{locale}/championFull.json` et `champion.json`, jamais `data/*/mode/` (T01 D4, test Vitest) ; les entrées seules sont comptées (`cdOnly`) dans `reports/sync-{version}.json`. Les entrées « Classic » de project_jade (`60xxxxxx`) n’entrent donc jamais dans les familles (T06) ; la ligne 234 « Classic » (96065 Prestige Classic Baron Kog’Maw) est une gamme ordinaire.

## G07 — K/DA ALL OUT et K/DA FIRESTARTER n’ont pas de ligne propre

- **Constat :** Aucune ligne « K/DA ALL OUT » ni « K/DA FIRESTARTER » dans `skinlines.json` : leurs 10 skins sont déjà dans la ligne 91 « K/DA ». K/DA couvre 5 champions.
- **Preuve :** Voir `skinline-proof.md`, section K/DA.
- **Suite :** Résolu (T06) : `kda` = ligne 91 seule, `pinned: true` (`scripts/family-map.json`, docs/familles-cibles.md). Aucun regroupement par nom ; le dédoublonnage d’un skin présent dans deux lignes d’une même famille est testé (Vitest).

## G08 — Legacy : deux sources en désaccord

- **Constat :** `skins.json` → `isLegacy` marque 422 skins ; la ligne 167 « Legacy » en contient 82, dont 29 marqués `isLegacy`.
- **Preuve :** Ex. `28031` Prestige K/DA Evelynn (2022) : `isLegacy: true`, ligne 91 seule.
- **Suite :** Résolu (T06) : la famille `legacy` vient du champ `isLegacy` (indépendant des gammes) ; la ligne 167 est dans `ignoredLines` de `scripts/family-map.json`, avec sa raison, et comptée dans `reports/reconcile-{version}.json`.

## G09 — Correspondance de version Data Dragon → CommunityDragon

- **Constat :** Aucune source ne publie la correspondance. Elle est déduite par `major.minor` (16.23.1 → 16.23). `latest` de CommunityDragon bouge sans préavis.
- **Preuve :** `https://raw.communitydragon.org/16.23/plugins/rcp-be-lol-game-data/global/default/v1/skins.json` répond pour le patch figé.
- **Suite :** T14 : T05 lit CommunityDragon au chemin `major.minor` explicite, jamais `latest`, et échoue si le patch n’existe pas encore (test Vitest) ; T14 réessaie au passage suivant.

## G10 — Data Dragon publié avec retard sur le patch

- **Constat :** « Updating Data Dragon after each League of Legends patch is a manual process, so it is not always updated immediately after a patch. » (doc Riot)
- **Preuve :** Version la plus récente au relevé : voir `versions.json` (figée : 16.23.1).
- **Suite :** T14 : détecter la nouvelle version par `versions.json`, pas par la date du patch.

## G11 — Nom de fichier d’image ≠ `id` du champion (casse)

- **Constat :** Audit des 4280 URL (loading + splash, 2140 entrées) : 7 ne répondent pas 200 avec `{id}_{num}.jpg`, toutes Fiddlesticks. Les chemins d’image de Data Dragon sont sensibles à la casse, et certains fichiers gardent l’ancienne casse `FiddleSticks`, qui répond 200 pour chacun.
- **Preuve :** `9009` loading 403 → 200 · `9027` loading 403 → 200 · `9027` splash 403 → 200 · `9037` loading 403 → 200 · `9037` splash 403 → 200 · `9046` loading 403 → 200 · `9046` splash 403 → 200
- **Suite :** Résolu (T05) : `pnpm catalog:sync` fait un HEAD sur chaque URL générée ; les 7 cas sont des correctifs sourcés de `scripts/overrides.json` (`imageAlias`), tout autre échec bloque la synchro et un correctif devenu inutile est signalé. Ne jamais déduire la casse.

## Contrôles sans écart

| Contrôle | Écarts |
|---|---:|
| Skins Data Dragon absents de CommunityDragon | 0 |
| Raretés inconnues | 0 |
| Lignes référencées absentes de `skinlines.json` | 0 |
| `skinId` ≠ `championId × 1000 + num` | 0 |
| `skinId` en double | 0 |
| Noms hors base divergents entre Data Dragon et CommunityDragon | 0 |

Exclusions du périmètre (T01 §2, rappel) : 7142 chromas, 5 paliers internes, 41 entrées CommunityDragon seules.

## Contrôles automatiques

| Contrôle | Résultat |
|---|---|
| Data Dragon 16.23.1 publiée (versions.json) | ✔ |
| CommunityDragon 16.23 = major.minor de Data Dragon | ✔ |
| Swain : fiche champion = championFull (id, num, name, parentSkin) | ✔ |
| Swain : chaque entrée non chroma a un num entier | ✔ |
| Swain : skinId = championId × 1000 + num | ✔ |
| Swain : une seule base | ✔ |
| Swain : mêmes IDs que la fixture T01 (11) | ✔ |
| Swain : chaque entrée existe dans CommunityDragon champions/50.json | ✔ |
| Swain : champions/50.json = skins.json (nom, rareté, gammes, legacy) | ✔ |
| Swain : noms non-base identiques entre les sources | ✔ |
| Fizz : fiche champion = championFull (id, num, name, parentSkin) | ✔ |
| Fizz : chaque entrée non chroma a un num entier | ✔ |
| Fizz : skinId = championId × 1000 + num | ✔ |
| Fizz : une seule base | ✔ |
| Fizz : mêmes IDs que la fixture T01 (14) | ✔ |
| Fizz : chaque entrée existe dans CommunityDragon champions/105.json | ✔ |
| Fizz : champions/105.json = skins.json (nom, rareté, gammes, legacy) | ✔ |
| Fizz : noms non-base identiques entre les sources | ✔ |
| Swain : « Chosen of the Wolf Swain » présent (50032) et son Prestige (50033) | ✔ |
| Star Guardian (toutes saisons) : noms exacts → IDs 19, 20, 119, 161 | ✔ |
| Star Guardian (toutes saisons) : aucune autre ligne au motif /star guardian/i | ✔ |
| Star Guardian (toutes saisons) : au moins 6 skins réels sur 6 champions | ✔ |
| PROJECT : noms exacts → IDs 18 | ✔ |
| PROJECT : aucune autre ligne au motif /^project\b/i | ✔ |
| PROJECT : au moins 6 skins réels sur 6 champions | ✔ |
| Program : noms exacts → IDs 17 | ✔ |
| Program : aucune autre ligne au motif /^program\b/i | ✔ |
| Program : au moins 6 skins réels sur 6 champions | ✔ |
| Blood Moon : noms exacts → IDs 12 | ✔ |
| Blood Moon : aucune autre ligne au motif /blood moon/i | ✔ |
| Blood Moon : au moins 6 skins réels sur 6 champions | ✔ |
| K/DA : noms exacts → IDs 91 | ✔ |
| K/DA : aucune autre ligne au motif /k\/da\|firestarter/i | ✔ |
| K/DA : au moins 6 skins réels sur 6 champions | ✔ |
| Program et PROJECT : deux IDs distincts (scénario 2) | ✔ |
| K/DA ALL OUT et FIRESTARTER : aucune ligne propre, tous leurs skins dans la ligne 91 | ✔ |
| K/DA : moins de 6 champions, donc `pinned` requis (T06) | ✔ |
| images : 4280 URL loading + splash du catalogue → 200, ou 200 via la casse historique (G11) | ✔ |
| Swain : image loading 200 pour chaque entrée (scénario 1) | ✔ |
| Swain : splash 200 pour chaque entrée | ✔ |
| Fizz : image loading 200 pour chaque entrée (scénario 1) | ✔ |
| Fizz : splash 200 pour chaque entrée | ✔ |
| Star Guardian (toutes saisons) : loading 200 sur l'échantillon (casse historique incluse) | ✔ |
| PROJECT : loading 200 sur l'échantillon (casse historique incluse) | ✔ |
| Program : loading 200 sur l'échantillon (casse historique incluse) | ✔ |
| Blood Moon : loading 200 sur l'échantillon (casse historique incluse) | ✔ |
| K/DA : loading 200 sur l'échantillon (casse historique incluse) | ✔ |
| politique : « LAST UPDATED: MAY 29, 2025 » inchangé sur https://developer.riotgames.com/policies/general | ✔ |
| politique : « LAST UPDATED: AUGUST 21, 2026 » inchangé sur https://developer.riotgames.com/policies/game-specific | ✔ |
| politique : « Last Updated: August 2018 » inchangé sur https://www.riotgames.com/en/legal | ✔ |
| politique : mention General Policies présente mot pour mot en ligne | ✔ |
| politique : mention General Policies recopiée dans docs/policy.md (gabarit et texte UI) | ✔ |
| politique : avis Legal Jibber Jabber §6 présente mot pour mot en ligne | ✔ |
| politique : avis Legal Jibber Jabber §6 recopiée dans docs/policy.md (gabarit et texte UI) | ✔ |
| politique : 30 citations de docs/policy.md présentes mot pour mot en ligne | ✔ |
| aucune anomalie de jointure dans buildCatalog (T01) | ✔ |
