# Règles des modes, du périmètre et des identités

Contrat de T01, consommé par T05 (catalogue), T06 (familles), T07 (domaine), T09 (sélecteurs) et T11 (persistance). Toute évolution de ce document passe par une mise à jour de `scripts/rules-examples.mjs` et de sa fixture.

**Statut :** validé le 27/11/2026 (T01). **Sources figées :** Data Dragon `16.23.1` (`championFull.json`, `en_US`) et CommunityDragon `16.23` (`skins.json`, `skinlines.json`).

## 0. Comment ce document est vérifié

Les chiffres ci-dessous ne sont pas saisis à la main. Ils sortent de l'implémentation de référence `scripts/rules-examples.mjs` (Node ≥ 20, sans dépendance), et la sortie est archivée dans `reports/rules-examples.json` :

```sh
node scripts/rules-examples.mjs --out reports/rules-examples.json   # régénère la fixture (code 1 si un contrôle échoue)
node scripts/rules-examples.mjs --md                                 # tableau du §6
node scripts/rules-examples.mjs --ddragon 16.24.1 --cdragon 16.24    # autre patch
```

L'exécution est déterministe : deux passages sur les mêmes versions donnent des fichiers identiques octet pour octet (`.gitattributes` force les fins de ligne LF). L'import du module (`buildCatalog`, `canonicalize`, `draftKey`, `eligibleKeys`, `RARITIES`, `DRAFT_KEY_RE`) ne fait ni appel réseau ni sortie. T07 le porte en TypeScript et ses tests doivent retrouver les mêmes chiffres.

> **Écart avec le ticket.** Le ticket demandait des exemples « calculés sur le catalogue de T05 ». C'est impossible : T05 dépend de T01 (via T02). Les exemples sont donc calculés sur un instantané figé des sources. T07 les recalcule sur le catalogue de T05, et tout écart doit être expliqué dans `reports/gaps.md`.

## 1. Matrice des modes

| Mode (UI) | `mode` | Entité éligible | Clé de carte | Cardinalité | Périmètre (`scope`) | Clé de brouillon (exemple) |
|---|---|---|---|---|---|---|
| Full Collection | `full` | skin du catalogue, bases comprises | `skinId` | 1 carte par skin | aucun | `full:all` |
| Best Skin per Champion | `best` | champion | `championId` | 1 carte par champion, qui affiche `choice[championId] ?? base` | aucun | `best:all` |
| Skin Lines | `lines` | skin hors base appartenant à au moins une famille cochée | `skinId` | union dédupliquée | `familyId[]`, ≥ 1, tri par point de code | `lines:project+star-guardian` |
| Single Champion | `single` | skin du champion, base comprise | `skinId` | base + skins | `[championId]`, exactement 1 | `single:105` |
| Selected Champions | `multi` | skin d'un des champions cochés, bases comprises | `skinId` | somme exacte, 1 base par champion | `championId[]`, ≥ 2, tri numérique | `multi:50+105` |
| Skin Rarity | `rarity` | skin hors base dont la rareté est cochée | `skinId` | union dédupliquée (un skin n'a qu'une rareté, c'est donc une partition) | `rarityId[]`, ≥ 1, tri par point de code | `rarity:mythic+ultimate` |
| Emotes (T19) | `emotes` | emote du catalogue | ID de l'emote (≥ 0) | 1 carte par emote | aucun | `emotes:all` |
| Summoner Icons (T19) | `icons` | icône du catalogue | ID de l'icône (≥ 0, 0 est valide) | 1 carte par icône | aucun | `icons:all` |
| Items (T22) | `items` | objet du jeu, actuel ou supprimé (`docs/catalogue.md` §11) | clé de l'objet : empreinte FNV-1a de son nom de groupe (> 0) | 1 carte par nom d'objet, tous ses IDs et modes confondus | aucun | `items:all` |

Filtres propres au mode Items (T22), sur la réserve seulement, jamais sur les rangs : **Mode** (un mode de jeu ; « All modes » par défaut) et **Period** (« This patch » : proposé au patch du fichier dans ce mode, ou dans un mode quelconque ; « Deleted » : proposé autrefois dans ce mode, plus aujourd'hui ; « All »). Un objet sans mode connu n'apparaît que sans filtre de mode, et compte comme supprimé. ARAM et ARAM: Mayhem forment un seul mode : Data Dragon ne les distingue pas.

Une emote et une icône peuvent porter le même ID. Le type est explicite (`type` dans le catalogue, `kind` sur la carte) et le mode, dans la clé de brouillon, sépare les deux espaces. `carryOver` ne reporte rien depuis ou vers ces modes.

Exemple chiffré par ligne (détail au §6) :

| Mode | Exemple | Résultat |
|---|---|---|
| `full` | catalogue complet | 2 140 cartes, 173 champions, 173 bases |
| `best` | catalogue complet | 173 cartes (une par champion) |
| `lines` | Star Guardian + PROJECT | 72 cartes = 39 + 33 (aucun skin commun), 50 champions, 0 base |
| `single` | Fizz | 14 cartes, dont 1 base |
| `multi` | Swain + Fizz | 25 cartes = 11 + 14, dont 2 bases |
| `rarity` | Mythic + Ultimate | 180 cartes = 173 + 7, 101 champions, 0 base |

## 2. Périmètre « PC live »

**Inclus :** chaque entrée de `data[*].skins[]` de Data Dragon pour le patch figé, en version PC, qui n'est pas exclue ci-dessous. La base (`num === 0`) est incluse et s'affiche « Base skin ».

**Exclus**, avec le critère exact :

| Contenu | Critère | Nombre (16.23) |
|---|---|---:|
| Chromas | l'entrée Data Dragon porte `parentSkin` | 7 142 |
| Paliers internes (transformations d'un même produit) | l'ID figure dans `questSkinInfo.tiers` d'un **autre** skin CommunityDragon | 5 |
| Entrées CommunityDragon absentes de Data Dragon | ID de `skins.json` absent de Data Dragon (en 16.23, tous des « Classic … » en `60xxxxxx`) | 41 |
| PBE, Wild Rift, TFT | absents du Data Dragon PC live, donc jamais lus | — |
| Formes en jeu (Kayn, Gnar, Elementalist Lux…) | pas d'entrée `skins[]` distincte, donc rien à exclure | — |

Entonnoir : 9 287 entrées `skins[]` = 7 142 chromas + **2 145 entrées retenues** (173 bases + 1 972 skins, dont 5 paliers). Avant la révision de D3 (29/11/2026), les 5 paliers étaient exclus : 2 140 entrées.

Paliers (D3 révisée le 29/11/2026 : chacun est une carte ; absent de CommunityDragon, il hérite de la rareté et des gammes de son palier de départ) :

| ID du palier | Nom | Palier de départ |
|---|---|---|
| 18080 | Immortalized Legend Tristana | 18079 Risen Legend Tristana |
| 103086 | Immortalized Legend Ahri | 103085 Risen Legend Ahri |
| 145071 | Immortalized Legend Kai'Sa | 145070 Risen Legend Kai'Sa |
| 147002 | K/DA ALL OUT Seraphine Rising Star | 147001 K/DA ALL OUT Seraphine Indie |
| 147003 | K/DA ALL OUT Seraphine Superstar | 147001 K/DA ALL OUT Seraphine Indie |

Les variantes vendues séparément restent des skins distincts, par exemple `105015` Prestige Fuzz Fizz et `105025` Prestige Fuzz Fizz (2022).

## 3. Clé de carte et invariants

- **Modes par skin** (`full`, `lines`, `single`, `multi`, `rarity`) : la clé est le `skinId` entier de Data Dragon.
- **Mode `best`** : la clé est le `championId` (le `key` numérique de Data Dragon). Le skin affiché vient de `choice[championId]`, ou de la base par défaut. Changer de skin ne change pas la clé, donc le rang est conservé.
- Un brouillon n'a qu'un mode. Ses clés sont donc toutes du même type : jamais de mélange entre `skinId` et `championId` dans un même brouillon.
- **Espaces disjoints** : `0 < championId < 1000 ≤ skinId` (le maximum vaut 950 en 16.23). T05 doit le valider, car une clé ambiguë rendrait la migration T11 incertaine.
- **Relation** : `skinId = championId × 1000 + num`, et la base est `championId × 1000`. Vérifié sur les 2 140 entrées. Une exception éventuelle va dans `reports/gaps.md` et ne sert jamais de règle de calcul : la relation est vérifiée, pas utilisée pour déduire.
- Les `skinId` sont uniques, et chaque champion a exactement une base.
- Les cartes éligibles sont renvoyées triées par clé croissante. L'ordre d'affichage de la réserve relève de T09.

## 4. Raretés

La rareté vient de CommunityDragon (`skins.json` → `rarity`) et n'est jamais devinée. Ordre d'affichage et de tri, de la plus haute à la plus basse :

| Ordre | Source | `rarityId` | Libellé UI | Skins (16.23) |
|---:|---|---|---|---:|
| 1 | `kTranscendent` | `transcendent` | Transcendent | 3 |
| 2 | `kExalted` | `exalted` | Exalted | 5 |
| 3 | `kUltimate` | `ultimate` | Ultimate | 7 |
| 4 | `kMythic` | `mythic` | Mythic | 173 |
| 5 | `kLegendary` | `legendary` | Legendary | 129 |
| 6 | `kEpic` | `epic` | Epic | 1 006 |
| 7 | `kRare` | `rare` | Rare | 19 |
| 8 | `kNoRarity` | `standard` | Standard | 625 |
| | | | **Total hors base** | **1 967** |

- Tris par date de la réserve (T19, T20) : « Release date » dans les modes de skins (patch de sortie, ou date du champion pour une base), « Date added » pour les emotes et les icônes (patch d'ajout au jeu, comparé par numéros : 9.2 avant 10.1). Inconnus en dernier dans les deux sens, égalités par nom ; les rangs ne bougent jamais (`docs/catalogue.md` §10).
- Les bases n'ont pas de rareté (`rarityId = null`). Elles ne sont jamais éligibles en mode `rarity` et se trient en dernier (« Base skins », T09).
- `standard` regroupe les skins payants sans palier (`kNoRarity`), par exemple Goth Annie. Ce n'est pas la base.
- Une valeur source inconnue, ou un skin absent de CommunityDragon, donne `rarityId = null` et une entrée au rapport d'écarts. Le skin reste dans les autres modes. En 16.23 : aucun écart.

## 5. Clé de brouillon

### 5.1 Grammaire

```
draftKey  = ("full" / "best" / "emotes" / "icons" / "items") ":all"
          / "single:" champId
          / "multi:"  champId 1*("+" champId)
          / ("lines" / "rarity") ":" slug *("+" slug)
champId   = %x31-39 *DIGIT           ; entier > 0, sans zéro initial
slug      = 1*(a-z / 0-9) *("-" 1*(a-z / 0-9))
```

Expression régulière équivalente : `DRAFT_KEY_RE` dans `scripts/rules-examples.mjs`. Le séparateur `+` et le préfixe `:` ne peuvent pas apparaître dans un identifiant, donc aucun échappement n'est nécessaire.

### 5.2 Canonisation

1. Supprimer les doublons du périmètre (`[Fizz, Swain, Fizz]` → `[Fizz, Swain]`). Les identifiants de champion sont d'abord convertis en nombre, puis dédoublonnés : `["105", 105]` est un seul champion et donne `single:105`, jamais `multi:105+105`.
2. Valider : `full`/`best` sans périmètre ; `single` = 1 champion ; `multi` ≥ 1 champion ; `lines`/`rarity` ≥ 1 identifiant connu. Un périmètre invalide est rejeté et ne produit jamais de clé.
3. Trier : les champions par **valeur numérique** (`[105, 50]` → `50+105`, pas `105+50`), les familles et raretés par point de code.
4. Inter-modes : `multi` avec un seul champion devient `single` (§5.3).

### 5.3 Règles d'identité

- **Ordre indifférent** : `[Swain, Fizz]` et `[Fizz, Swain]` donnent `multi:50+105`. C'est vrai aussi pour `lines` et `rarity`.
- **Périmètre identique, brouillon identique** : Selected Champions réduit à Fizz et Single Champion Fizz partagent `single:105`. Retirer Fizz de Swain + Fizz ouvre donc `single:50`, puis le remettre restaure `multi:50+105` (scénario T09).
- **Indépendance du patch** : la clé ne contient ni `catalogVersion` ni hash. Un brouillon survit aux patchs, et la migration (T11) rapproche ses clés de carte du nouveau catalogue.
- **IDs plutôt que noms** : les identifiants de champion sont les `key` numériques, pas les alias Data Dragon (`MonkeyKing` pour Wukong, `Nunu` pour Nunu & Willump). Les alias lisibles restent possibles dans l'URL (T09 : `/edit/multi/Fizz+Swain`), convertis à la frontière du routage.

## 6. Exemples chiffrés (16.23.1 / 16.23)

| Mode | Entrée | Clé de brouillon | Cartes | Champions | Bases |
|---|---|---|---:|---:|---:|
| Full Collection | — | `full:all` | 2 140 | 173 | 173 |
| Best Skin per Champion | — | `best:all` | 173 | 173 | — ¹ |
| Skin Lines | Star Guardian | `lines:star-guardian` | 39 | 27 | 0 |
| Skin Lines | PROJECT | `lines:project` | 33 | 28 | 0 |
| Skin Lines | PROJECT + Star Guardian | `lines:project+star-guardian` | 72 | 50 | 0 |
| Skin Lines | Elderwood + Coven | `lines:coven+elderwood` | 43 ² | 38 | 0 |
| Single Champion | Swain (50) | `single:50` | 11 | 1 | 1 |
| Single Champion | Fizz (105) | `single:105` | 14 | 1 | 1 |
| Single Champion | Nocturne (56) | `single:56` | 11 | 1 | 1 |
| Selected Champions | Swain + Fizz | `multi:50+105` | 25 | 2 | 2 |
| Selected Champions | Fizz + Swain | `multi:50+105` | 25 | 2 | 2 |
| Selected Champions | Fizz seul | `single:105` ³ | 14 | 1 | 1 |
| Skin Rarity | Mythic | `rarity:mythic` | 173 | 99 | 0 |
| Skin Rarity | Ultimate + Mythic | `rarity:mythic+ultimate` | 180 | 101 | 0 |
| Skin Rarity | Transcendent + Exalted | `rarity:exalted+transcendent` | 8 | 8 | 0 |

¹ En `best`, les cartes sont des champions : Swain et Fizz y ont chacun une carte (`50` et `105`), qui affiche `50000` ou `105000` tant qu'aucun choix n'est fait.
² 17 + 27 − 1 : Old God Nocturne (`56007`) est dans Elderwood et dans Coven et ne compte qu'une fois.
³ Canonisation `multi` → `single` (§5.3).

Lecture par cas de référence :

| Cas | `full` | `best` | `lines` | `single` | `multi` | `rarity` |
|---|---|---|---|---|---|---|
| Swain | ses 11 entrées parmi 2 140 | 1 carte `50` | aucune famille d'exemple | 11 | avec Fizz : 25 | 2 Mythic (`50011`, `50033`) |
| Fizz | ses 14 entrées parmi 2 140 | 1 carte `105` | aucune famille d'exemple | 14 | avec Swain : 25 | 2 Mythic (`105015`, `105025`) |
| Star Guardian + PROJECT | 72 cartes, 0 base | sans objet | 72 | sans objet | sans objet | sans objet |

**Swain (50)** : 50000 Base skin · 50001 Northern Front [standard] · 50002 Bilgewater [standard] · 50003 Tyrant [epic] · 50004 Dragon Master [epic] · 50011 Hextech [mythic] · 50012 Crystal Rose [epic] · 50021 Winterblessed [epic] · 50032 Chosen of the Wolf [epic] · 50033 Prestige Chosen of the Wolf [mythic] · 50042 Fried Chicken King [epic].

**Fizz (105)** : 105000 Base skin · 105001 Atlantean [standard] · 105002 Tundra [standard] · 105003 Fisherman [standard] · 105004 Void [epic] · 105008 Cottontail [standard] · 105009 Super Galaxy [epic] · 105010 Omega Squad [epic] · 105014 Fuzz [epic] · 105015 Prestige Fuzz [mythic] · 105016 Little Devil [epic] · 105025 Prestige Fuzz (2022) [mythic] · 105026 Astronaut [epic] · 105035 Rain Shepherd [epic].

Les numéros ont des trous (Swain : 0–4, 11, 12, 21, 32, 33, 42), et ce sont eux qui servent aux URL d'image (T05).

**Familles.** Les familles sont rattachées par ID de ligne CommunityDragon, jamais par nom : `star-guardian` = 19, 20, 119, 161 (saisons 1 à 4) ; `project` = 18 ; `program` = 17 (distinct de PROJECT) ; `kda` = 91 ; `blood-moon` = 12 ; `elderwood` = 58 ; `coven` = 92 (« Broken Covenant », 190, est une autre ligne). Depuis T06, le script lit la table canonique `scripts/family-map.json` (202 familles, dont 107 proposées : `docs/familles-cibles.md`) au lieu de sa table provisoire. Les chiffres `lines` ci-dessus sont inchangés : ces sept familles ont gardé leurs identifiants et leurs lignes. La fixture gagne `details.kda`, `details.families` et trois contrôles (seuil, K/DA `pinned`, aucune base rattachée).

## 7. Décisions

`CLAUDE.md`, le brief, le prototype et `data/*.json`, cités en entrée du ticket, n'étaient pas disponibles pendant T01. Les questions ouvertes sont donc tranchées ici, chacune avec sa raison.

| # | Décision | Raison |
|---|---|---|
| D1 | Les identifiants de champion dans le périmètre et la clé de brouillon sont les `key` numériques (`single:105`), pas les alias (`single:Fizz`) proposés par le ticket. | Ils sont immuables et servent à composer les `skinId`. Les alias diffèrent des noms (`MonkeyKing`) et sont des détails internes de Data Dragon. L'URL garde des alias lisibles (T09). |
| D2 | `multi` avec un seul champion devient `single`. | Même périmètre, mêmes cartes : deux brouillons divergents pour le même ensemble surprendraient le joueur. Cela permet aussi le scénario « retirer puis réajouter » de T09. |
| D3 | **Révisée le 29/11/2026 (demande de Tristan)** : chaque palier d'un produit à paliers (Risen → Immortalized Legend, K/DA ALL OUT Seraphine) est une carte. Un palier absent de CommunityDragon hérite de la rareté et des gammes de son palier de départ. Avant : une seule carte, sous l'ID du palier de départ. | Chaque palier a sa propre illustration, que les joueurs veulent classer (Immortalized Legend Ahri, Kai'Sa, Tristana). Le critère reste structurel (`questSkinInfo.tiers`), donc les futurs produits à paliers sont couverts. |
| D4 | Le catalogue est la source Data Dragon. Les entrées présentes seulement dans CommunityDragon sont exclues. | Data Dragon est la source officielle du client PC (T02). Les 41 entrées en `60xxxxxx` (« Classic … ») ne figurent pas dans Data Dragon PC. |
| D5 | En `best`, la clé est `championId`. Le choix du skin est un attribut (`choice`), pas une clé. | Changer de skin ne doit pas déclasser le champion. |
| D6 | La rareté vient uniquement de CommunityDragon. Une base n'a pas de rareté. Une valeur inconnue donne `null` et un rapport, jamais une supposition. | Data Dragon n'expose pas la rareté. Le contrôle de partition garantit que rien n'est perdu ni compté deux fois. |
| D7 | Les identifiants sont dédoublonnés et triés. Champions : tri numérique ; familles et raretés : tri par point de code. | Clé indépendante de l'ordre de saisie et de la locale (pas de `localeCompare`). |
| D8 | La clé de brouillon est indépendante du patch. | Les brouillons doivent survivre aux mises à jour, et T11 migre les cartes, pas les clés. |
| D9 | `lines` n'inclut jamais les bases. Un skin présent dans plusieurs familles cochées n'apparaît qu'une fois. | Une base n'appartient à aucune gamme, et la clé de carte est le `skinId`, donc l'union est naturellement dédupliquée. |
| D10 | La validation du périmètre `lines` porte sur **toutes** les familles connues, pas seulement celles au-dessus du seuil. | T09 doit pouvoir rouvrir un brouillon dont la famille est passée sous le seuil de 6 champions. |

## 8. Ce que les tickets suivants doivent reprendre

- **T05** : appliquer exactement le §2 (`parentSkin`, `questSkinInfo.tiers`, Data Dragon comme source). Valider les invariants du §3 (unicité, une base par champion, espaces disjoints, `skinId = championId × 1000 + num` signalé et non utilisé pour déduire). Comparer ses totaux à `reports/rules-examples.json` (2 140 / 173 en 16.23).
- **T06** (fait) : la table provisoire `FAMILIES` est remplacée par `scripts/family-map.json`, passée explicitement à `buildCatalog(dd, cdSkins, cdSkinlines, familyMap)` : l'import reste sans effet. La fixture est régénérée (identique octet pour octet à chaque passage), et les chiffres `lines` du §6 n'ont pas changé.
- **T07** (fait) : porter `canonicalize`, `draftKey`, `eligibleKeys` et `DRAFT_KEY_RE` dans `src/domain/scope.ts` ; les tests rejouent les 15 exemples et les contrôles du §9. `carryOver` ne reporte des rangs qu'entre modes par skin (jamais entre `best` et un autre mode, car les clés diffèrent). Recalculés sur le catalogue de T05 + T06 (16.23.1), les 15 exemples donnent les mêmes chiffres, sans écart. `scope.test.ts` compare aussi `eligibleKeys` et `draftKey` à la référence sur 390 sélections, doublons mixtes compris. T07 a révélé un défaut de la référence : elle dédoublonnait avant la conversion en nombre (`["105", 105]` donnait `multi:105+105`). La référence est corrigée (§5.2, contrôle 15) et le port et la référence sont maintenant identiques, sans écart.
- **T09** : l'URL utilise les alias, et le routage les convertit en `championId` avant `draftKey`. Le compteur « N skins · M champions » est `eligibleKeys` (exemple : Mythic = 173 skins · 99 champions).
- **T11** : au chargement, un identifiant de périmètre ou une clé de carte inconnus ne lèvent pas d'erreur. Ils passent par la migration (« Unavailable entry »).

## 9. Contrôles automatiques

`scripts/rules-examples.mjs` échoue (code 1) si l'un de ces contrôles est faux :

1. `multi` Swain + Fizz = |Swain| + |Fizz| ;
2. … et contient exactement 2 bases ;
3. clé `multi` indépendante de l'ordre ;
4. `multi` à un champion = `single` ;
5. une base par champion, autant de bases que de champions ;
6. `full` = toutes les entrées retenues ;
7. `best` = une carte par champion ;
8. `lines` : union dédupliquée (Elderwood + Coven = 17 + 27 − 1) ;
9. `rarity` : aucune base éligible ;
10. `rarity` : les 8 raretés partitionnent les skins hors base ;
11. chaque palier est une entrée du catalogue (D3 révisée) ;
12. toutes les clés d'exemple respectent `DRAFT_KEY_RE` ;
13. tri numérique des champions (`50+105`) ;
14. clés `lines` et `rarity` indépendantes de l'ordre ;
15. doublons du périmètre ignorés, y compris entre `"105"` et `105` (`["105", 105]` → `single:105`) ;
16. espaces de clés disjoints (`championId < 1000 ≤ skinId`) ;
17. `skinId = championId × 1000 + num` sur toutes les entrées ;
18. `skinId` uniques ;
19. (T06) borne du seuil sur les données réelles : les familles non `pinned` à 5 champions existent et sont toutes masquées, celles à 6 existent et sont toutes proposées, et aucune famille non `pinned` n'est proposée sous 6 (le littéral 6 est volontairement écrit en dur, pour qu'un changement de `FAMILY_THRESHOLD` fasse échouer ce contrôle) ;
20. (T06) K/DA est proposé malgré 5 champions (`pinned`) ;
21. (T06) aucune base n'est rattachée à une famille ;
22. périmètres invalides rejetés (périmètre en `full`, deux champions en `single`, champion inconnu, famille inconnue, rareté `base`).
