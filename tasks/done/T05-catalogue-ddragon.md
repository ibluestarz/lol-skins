# T05 — Générer champions, skins, illustrations et manifeste depuis Data Dragon

**Dépend de :** T02, T03 · **Statut :** Fait (vérifié)

## Objectif
Un catalogue statique complet pour une version Data Dragon figée, produit hors chargement de page.

## Périmètre
`scripts/sync-catalog.ts` et `scripts/validate-catalog.ts`. Schéma défini dans `docs/catalogue.md`. Gammes exclues (T06).

## Entrées
Routes Data Dragon, `scripts/overrides.json` (correctifs sourcés issus de `reports/gaps.md`).

## Sorties
`public/catalog/{version}/catalog.json`, `public/catalog/current.json`, `reports/sync-{version}.json` (totaux, durées, échecs).

## Point de départ
`data/catalog-import.json` (CommunityDragon, 173 champions, 2 140 entrées) sert de référence : la synchro Data Dragon doit retrouver les mêmes IDs et signaler chaque écart dans `reports/gaps.md`.

## Étapes
1. Résoudre `versions[0]`, la figer, l'écrire dans le manifeste avec `locale` et `syncedAt`.
2. Lire l'index, puis les fiches (concurrence 6, reprises).
3. Mapper `skins[]` : `id` (int), `num`, `name` (base → « Base skin » en UI), `isBase = num === 0`. Ignorer `chromas`.
4. Construire les URLs d'image depuis `alias` et `num`.
5. Valider (zod) l'unicité, une base par champion et les relations. Comparer au catalogue précédent.
6. Calculer `contentHash` (SHA-256 du JSON canonique).

## Scénarios
- Étant donné la version figée, quand je synchronise, alors Swain et Fizz ont chacun exactement une base et toutes leurs entrées non chroma.
- Étant donné un champion avec des `num` à trous (0, 1, 2, 11…), alors les URLs utilisent ces `num` et répondent 200.
- Étant donné une baisse de 5 % du nombre de skins, alors la validation échoue et `current.json` ne change pas.

## Vérification
`pnpm catalog:sync && pnpm catalog:validate`. Tests Vitest sur une fixture réduite. HEAD sur un échantillon d'images.

## Définition de terminé
Catalogue complet du patch, IDs uniques, une base par champion, rapport de synchro archivé.

## Écarts et décisions (27/11/2026)

Entrées absentes : `docs/catalogue.md` (rédigé ici), `scripts/overrides.json` (créé ici), `data/catalog-import.json` (toujours absent, gaps G01). Le point de départ est donc la fixture T01 `reports/rules-examples.json`, qui donne les mêmes chiffres (173 champions, 2 140 entrées).

1. **Paliers exclus en plus des chromas.** L'étape 3 n'excluait que les chromas. Le contrat T01 (§2, D3) exclut aussi les 5 paliers internes (Immortalized Legend, K/DA ALL OUT Seraphine Rising Star et Superstar). Leur critère est structurel : `questSkinInfo.tiers` dans CommunityDragon `skins.json`. Ce fichier est donc lu, au chemin `major.minor` explicite, jamais `latest` : un patch absent fait échouer la synchro (gaps G09). Rareté et gammes restent à T06.
2. **`championFull.json` au lieu de 173 fiches.** Une requête et un instantané cohérent, la même source que les contrats T01 et T02, au lieu de 174 requêtes. Il est contrôlé contre l'index `champion.json` (même version, même liste de champions). La concurrence de 6 et les reprises servent là où est le volume : les images.
3. **HEAD sur chaque image, pas sur un échantillon.** gaps G11 l'exige : 4 287 URL (loading + splash, plus l'URL standard des 7 correctifs pour repérer ceux qui deviennent inutiles), environ 5 minutes. `catalog:validate --images N` garde le contrôle par échantillon du ticket.
4. **`contentHash` sans `syncedAt`.** Si la date entrait dans l'empreinte, chaque passage changerait le hash, et T14 ne pourrait jamais conclure que rien n'a changé. `syncedAt` vit dans le manifeste. Même version et même contenu donnent `unchanged`, sans aucune réécriture.
5. **Publication atomique.** Construction, images et validation d'abord, puis le catalogue, puis `current.json` en dernier, chacun par renommage. Un échec laisse `public/catalog/` intact (scénario 3, testé).
6. **Seuil de baisse : 1 %.** Le ticket donnait l'exemple de 5 % sans fixer de seuil. Riot ne retire presque jamais de skins : plus de 1 % d'entrées en moins, ou un champion disparu, bloque. Les entrées disparues sous le seuil sont signalées.
7. **URL d'image calculées, pas stockées.** Le catalogue garde `alias` et `num`, plus un `imageAlias` par image corrigée. Une seule fonction, `imageUrl` (`src/catalog/images.ts`), sert aux scripts et à l'app. Résultat : 191 Ko, 29 Ko en gzip.
8. **Schéma partagé.** `src/catalog/schema.ts` (zod 4.6.7, en dépendance de l'app pour T07 et T12) est la source des types et de la validation, côté scripts comme côté app.
9. **Contrat T01 vérifié à chaque synchro.** Les entrées retenues doivent être exactement celles de `buildCatalog` (`scripts/rules-examples.mjs`, non modifié). À version égale, la validation compare aussi les totaux et les IDs Swain et Fizz à la fixture T01.
10. **Cache revalidé, pas immuable.** `/catalog/*` est servi en `max-age=0, must-revalidate`. Un catalogue versionné change au même chemin quand T06 l'enrichit, donc `immutable` y serait faux. Un chemin à empreinte relève de T12.
11. **Manifeste avec `previous`** (version et empreinte du dernier catalogue d'une autre version) : c'est ce dont le retour arrière de T14 a besoin.
12. **CI hors ligne.** Le catalogue généré est versionné dans git. La CI et `pnpm check` lancent `catalog:validate` sans réseau. La synchro (réseau) reste locale, puis passe dans T14.
13. **Registre des écarts.** `reports/gaps.md` reste généré par la sonde T02. Les textes de suite y sont mis à jour : G02, G03, G04, G06 et G11 passent en « Résolu (T05) », G05 et G09 sont rattachés à T12 et T14, et G01 reste ouvert. La synchro n'a trouvé aucun nouvel écart.

## Scénarios → preuves

| Scénario | Preuve |
|---|---|
| Swain et Fizz : une base chacun, toutes les entrées non chroma | `build.test.ts` (fixture réelle) et `sync.test.ts` (catalogue publié du dépôt) : IDs exacts de `docs/regles.md` §6 ; `validate` contre la fixture T01 |
| `num` à trous → URL en 200 | `build.test.ts` (`Swain_42`, casse G11) ; synchro : 4 287/4 287 en 200 ; `catalog:validate --images 40` : 80/80 |
| Baisse de 5 % → échec, `current.json` inchangé | `validate.test.ts` (5 % → échec, 0,5 % → avertissement) ; `sync.test.ts` (6 % → échec, fichiers identiques octet pour octet, aucun fichier temporaire) |

## Journal de vérification (27/11/2026, Node 22.23.5, pnpm 12.23.0)

- `pnpm catalog:sync` (Data Dragon `16.23.1` = `versions[0]`, CommunityDragon `16.23`) : `published`. 9 287 entrées Data Dragon = 7 142 chromas + 5 paliers + **2 140 retenues** (173 bases + 1 967 skins), 173 champions, 41 entrées CommunityDragon seules ignorées. Identique à la fixture T01 et à son `buildCatalog`. Images : 4 287 HEAD, 4 280/4 280 en 200 (dont 7 via `overrides.json`), 0 correctif inutile, 0 avertissement. Environ 75 s à 5 min selon le CDN.
- Seconde passe : `unchanged`, `current.json` et `catalog.json` identiques octet pour octet. Régénération depuis un `public/catalog/` vide : même fichier (même SHA-256), même `contentHash` (`sha256-ec73e27e…7898`).
- `pnpm catalog:validate --images 40` : vert, 80/80 images en 200 (Swain, Fizz, les 4 skins corrigés de Fiddlesticks, puis des entrées réparties).
- `pnpm check` : lint, typecheck, 95 tests unitaires (dont 63 nouveaux dans `scripts/catalog/`), `catalog:validate`, build, 64 E2E : vert. `pnpm cf:check` : les deux dry-runs passent. Deux mutations (seuil à 10 %, paliers non exclus) font bien échouer les tests visés.
- `wrangler dev` : `/catalog/current.json` et `/catalog/16.23.1/catalog.json` → 200, `Cache-Control: public, max-age=0, must-revalidate`, ETag, `noindex` conservé.
- Non-régression T01/T02 : `rules-examples.mjs` régénère une fixture identique octet pour octet. `probe-sources.ts` : 56/56 contrôles verts, seul `gaps.md` change (textes de suite).
