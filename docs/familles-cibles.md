# Familles de skins

Livrable de T06. Consommé par T07 (domaine), T09 (sélecteur Skin Lines, tri Rarity), T11 (migration des brouillons `lines:`) et T14 (nouvelles gammes par PR). Le schéma est `docs/catalogue.md` §2 et §7.

**Statut :** validé le 27/11/2026 sur Data Dragon `16.23.1` et CommunityDragon `16.23`.

## 1. Règles

1. **Par ID, jamais par nom.** Un skin appartient à une famille si l'une de ses lignes CommunityDragon (`skins.json` → `skinLines[].id`) figure dans la famille. Les noms ne servent qu'à l'affichage et à la comparaison avec la liste cible (§4).
2. **Union dédupliquée.** Une famille réunit une ou plusieurs lignes. Un skin compte une seule fois par famille, même s'il est dans deux de ses lignes (K/DA et K/DA ALL OUT, scénario 4). Un skin peut appartenir à plusieurs familles : 56007 Old God Nocturne est dans `elderwood` et dans `coven`.
3. **Comptes hors bases et chromas.** `skinCount` et `championCount` portent sur les skins du catalogue (`docs/catalogue.md` §3 : chromas et paliers déjà exclus), bases exclues (T01 D9).
4. **Seuil.** `listed = championCount >= 6 || pinned`. Seule `kda` est `pinned` (23 skins, 5 champions).
5. **Toutes les familles sont publiées.** `families[]` contient les 202 familles connues, qu'elles soient proposées ou non : un brouillon dont la famille passe sous le seuil reste ouvrable (T01 D10).
6. **Rien n'est deviné.** Une ligne absente de la table, une rareté inconnue ou un skin absent de CommunityDragon : le skin reste au catalogue, sans famille ou avec `rarityId: null`, et l'écart va dans `reports/reconcile-{version}.json`.

## 2. Table canonique : `scripts/family-map.json`

Maintenue à la main, par PR. Elle est à côté de `scripts/overrides.json`, et non dans `data/` comme le disait le point de départ du ticket : ce sont les deux entrées éditées à la main de la synchro.

```json
{
  "validatedAt": "2026-11-27",
  "cdragonPatch": "16.23",
  "families": [
    { "id": "kda", "name": "K/DA", "lines": [91], "pinned": true, "note": "…" },
    { "id": "legacy", "name": "Legacy", "flag": "isLegacy", "note": "…" },
    { "id": "star-guardian", "name": "Star Guardian", "lines": [19, 20, 119, 161], "note": "…" }
  ],
  "ignoredLines": [{ "id": 167, "reason": "…" }]
}
```

- `id` : l'identifiant de famille, qui entre dans les clés de brouillon (`lines:project+star-guardian`, `docs/regles.md` §5). Il suit la grammaire `[a-z0-9]+(-[a-z0-9]+)*` et il est **figé** : on ne le recalcule jamais depuis le nom, même si Riot renomme la gamme.
- `lines` ou `flag` : soit des IDs de lignes, soit un champ booléen de `skins.json` (aujourd'hui seulement `isLegacy`).
- `note` : la justification d'un regroupement, d'un renommage ou d'un `pinned`. Sans `note`, le nom d'une famille à une seule ligne doit être celui de `skinlines.json`, sinon l'écart est signalé.
- `checkFamilyMap` refuse la table si une ligne est dans deux familles, si une ligne est à la fois rattachée et ignorée, si un `id` est en double, ou si les familles ne sont pas triées par `id`.

Chacune des 230 lignes de `skinlines.json` est soit dans une famille, soit dans `ignoredLines`. Une ligne qui n'est nulle part est donc forcément nouvelle, et elle est signalée.

### Regroupements (plusieurs lignes, une famille)

| Famille | Lignes CommunityDragon | Skins | Champions | Raison |
|---|---|---:|---:|---|
| Star Guardian | 19, 20, 119, 161 (saisons 1 à 4) | 39 | 27 | Ticket, étape 3 |
| World Champions | 1–6, 75, 107, 130, 145, 158, 194, 207, 220, 232 (2011 à 2025) | 84 | 72 | Une ligne par année. Distinct de **World Championship** (8 : 14 skins, 13 champions) |
| Lunar Revel | 53 Warring Kingdoms, 54 Firecracker, 55 Lunar Revel | 47 | 40 | Famille composite citée par le ticket. Lunar Beast (142) reste à part |
| Pentakill | 16, 151 (Pentakill III: The Lost Chapter) | 13 | 7 | Même groupe |
| Spirit Blossom | 171, 218 (Spirit Blossom Springs) | 43 | 36 | Même univers |
| Arcade | 10 Heroes, 11 Battle Bosses | 19 | 17 | La liste cible dit « Arcade » |
| Bilgewater | 49 Burning Tides, 74 Curse of the Drowned, 177 Mercs | 19 | 18 | La liste cible dit « Bilgewater » |
| Crystalis | 195 Motus, 202 Indomitus | 6 | 6 | La liste cible dit « Crystalis » (3 + 3 champions) |
| Nightbringer and Dawnbringer | 193 (composite), 124, 125 | 28 | 23 | 124 « Dawnbringer » et 125 « Nightbringer » n'ont aucun skin au patch figé |

**Renommage :** la ligne 63 s'appelle « arcticops » dans CommunityDragon ; la famille `arctic-ops` s'affiche « Arctic Ops », comme dans la liste cible.

**Restent séparées** (lignes distinctes) : Program (17) et PROJECT (18) ; Crime City (51) et Crime City Nightmare (149, 5 champions, non proposée) ; Masque of the Black Rose (211) et Black Rose Group (134, 5 champions) ; Mecha (35) et Mecha Kingdoms (127) ; Elderwood (58) et Coven (92), tout comme Broken Covenant (190).

### Cas particuliers

| Cas | Décision |
|---|---|
| **K/DA** | `kda` = ligne 91 seule, `pinned: true`. K/DA ALL OUT et K/DA FIRESTARTER n'ont pas de ligne propre : leurs 10 skins sont déjà dans la 91 (gaps G07, `reports/skinline-proof.md`). |
| **Legacy** | `legacy` vient de `isLegacy` (422 skins, 141 champions), indépendamment des gammes (étape 4 bis, gaps G08). La ligne 167 « Legacy » (82 skins, dont 29 seulement marqués `isLegacy`) est dans `ignoredLines`. Un skin Legacy garde aussi ses gammes (105016 Little Devil Fizz : `demonic` et `legacy`). |
| **PsyOps** | Ligne **133** (le ticket disait 134, qui est Black Rose Group). 7 skins, 6 champions : proposée. |
| **« Classic »** | La ligne 234 « Classic » ne contient que 96065 Prestige Classic Baron Kog'Maw, un vrai skin Data Dragon : c'est une famille ordinaire (1 champion, non proposée). Les entrées « Classic » de project_jade (`60xxxxxx`) sont exclues du catalogue dès T05 (gaps G06) et ne peuvent pas entrer dans une famille. |
| **True Damage** | 15 skins, 5 champions : non proposée. Seul K/DA est `pinned` (ticket). |
| **True Warrior** | La ligne 185 existe dans `skinlines.json`, mais aucun skin ne la porte en 16.23 : la famille a 0 skin (`emptyFamilies` du rapport). |
| Ligne 0 | Entrée vide (nom et description vides) : ignorée. |

## 3. Rareté

Le même adaptateur lit `skins.json` → `rarity` selon le tableau de `docs/catalogue.md` §7 (`RARITIES` dans `src/catalog/schema.ts`). Une base a `rarityId: null`. En 16.23, aucune valeur n'est inconnue, et les comptes sont ceux de la fixture T01 (`totals.byRarity`), ce que la validation vérifie : transcendent 3, exalted 5, ultimate 7, mythic 173, legendary 129, epic 1 006, rare 19, standard 625.

## 4. Liste cible : `data/target-families.json`

Le ticket citait une liste de 106 familles dans `data/target-families.json` et `docs/familles-cibles.md`, qui étaient absents du dépôt. Le porteur du projet a fourni la liste le 27/11/2026 : elle compte **107 noms**, pas 106. Le calcul en trouve exactement 107 proposées : ce sont les mêmes 107 (aucune absente, aucune en trop, aucune présente mais masquée).

`pnpm catalog:check-families` (hors ligne, dans `pnpm check` et en CI) compare les familles proposées du catalogue publié à la liste, par nom affiché, et écrit `reports/families-diff.md`. Trois types d'écart :

| Type | Sens |
|---|---|
| `missing` | nom cible sans famille de ce nom dans le catalogue |
| `unlisted` | famille présente, mais sous le seuil et non `pinned` |
| `extra` | famille proposée absente de la liste |

Un écart accepté s'inscrit dans `documentedGaps`, avec sa raison et sa source. On ne retouche jamais la table pour coller à la liste : on corrige la table si elle est fausse (preuve par ID), sinon on documente l'écart. La CI vérifie aussi que `reports/families-diff.md` versionné est à jour.

**T14 :** seuls `missing` et `unlisted` non documentés font échouer la commande (code 1), et bloquent aussi la publication dans la synchro (garde-fou du ticket : une famille attendue qui disparaît ou passe sous le seuil). Un `extra` non documenté (une famille qui atteint 6 champions à un nouveau patch) est publié, signalé « à ajouter à la liste cible » dans le rapport, et ajouté à `data/target-families.json` par la PR automatique (`docs/catalogue.md` §9.3). Les comptes de champions vivent dans `reports/families-diff.md`, régénéré et commité à chaque publication : la liste cible ne porte que des noms.

## 5. Rapprochement et repli

À chaque synchro, `reports/reconcile-{version}.json` liste :

- les lignes inconnues et leurs skins ;
- les skins absents de CommunityDragon ;
- les raretés inconnues ;
- les lignes de la table absentes de `skinlines.json` ;
- les écarts de nom ;
- les lignes de `skinlines.json` absentes de la table ;
- les lignes ignorées (avec leur compte) ;
- les skins rattachés à plusieurs familles ;
- les familles vides.

Ce rapport est informatif : les écarts qui demandent une action ressortent en avertissements de la synchro et ne bloquent jamais les skins.

En 16.23, tout ce qui demanderait une action est vide. Restent des éléments justifiés : 2 lignes ignorées (0, 167), 393 skins dans plusieurs familles (des skins Legacy, plus Old God Nocturne), et 1 famille vide (True Warrior).

**Repli (étape 5).** L'appartenance vient de `skins.json`, que la synchro exige déjà (paliers, rareté) : s'il manque, la synchro échoue et le catalogue publié reste en place (T05). Si seul `skinlines.json` tombe, la synchro publie quand même, avec les noms de la dernière table validée. Le manifeste le signale dans `familiesCoverage` :

```json
"familiesCoverage": {
  "mapValidatedAt": "2026-11-27", "mapPatch": "16.23", "namesVerified": true,
  "nonBaseSkins": 1967, "mappedSkins": 1967, "coverage": 1, "unknownLines": []
}
```

`namesVerified: false` veut dire que `skinlines.json` était indisponible. `coverage < 1` veut dire que des skins portent une ligne que la table ne connaît pas encore : ces skins restent dans tous les modes, et seule leur famille manque jusqu'à la PR qui ajoute la ligne (T14, `docs/catalogue.md` §9.3). Côté site, `namesVerified: false` affiche dans le sélecteur Skin Lines le bandeau de la maquette (« State — skin line source unavailable ») : « Skin line source unavailable. Using the last verified mapping from <mapValidatedAt>. Other tier lists are not affected. » Une panne de `skinlines.json` sur un contenu inchangé ne republie rien : le bandeau n'apparaît que si un nouveau contenu a dû être publié pendant la panne.

## 6. Contrôles manuels (16.23.1)

| Cas | Résultat |
|---|---|
| Swain | 11 entrées. Raretés identiques à `docs/regles.md` §6 (50011 et 50033 Mythic, 50001 et 50002 Standard, le reste Epic). Familles : 50001 `arctic-ops`, 50002 `bilgewater`, 50032 et 50033 `chosen-of-the-wolf` (5 champions, non proposée)… |
| Fizz | 14 entrées. Raretés identiques à §6 (105015 et 105025 Mythic). 105014, 105015 et 105025 sont dans `cats-versus-dogs` ; 105016 et 105025 sont aussi `legacy`. 105002 Tundra Fizz n'a aucune ligne. |
| Star Guardian | 39 skins, 27 champions, proposée (4 saisons réunies, aucun skin commun) |
| PROJECT / Program | 33 / 28 et 6 / 6 : deux familles proposées, distinctes |
| Blood Moon | 25 skins, 23 champions, proposée |
| K/DA | 23 skins, 5 champions, `pinned`, proposée (25 skins depuis la révision de D3 le 29/11 : paliers de K/DA ALL OUT Seraphine) |

Ces chiffres sont figés dans le test « catalogue publié du dépôt » (`scripts/catalog/sync.test.ts`).
