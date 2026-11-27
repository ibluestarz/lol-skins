# Preuve des gammes de référence

Généré par `node scripts/probe-sources.ts`. Ne pas éditer à la main. Sources figées : Data Dragon `16.23.1`, CommunityDragon `16.23` (`skinlines.json`, `skins.json`). Périmètre T01 : skins hors base, sans chromas ni paliers, présents dans Data Dragon.

Méthode : chaque ligne est retrouvée par **nom exact** dans `skinlines.json`, puis comparée à l’ID attendu (`docs/regles.md` §6). Une recherche par motif vérifie ensuite qu’aucune autre ligne (nouvelle saison, sous-gamme) n’existe. Les 6 skins contrôlés sont le premier skin (ID croissant) de 6 champions différents, et leur image de chargement répond 200 (directement, ou via la casse historique documentée en `gaps.md` G11).

## Synthèse

| Famille | Ligne(s) CommunityDragon | Skins | Champions | Seuil 6 champions |
|---|---|---:|---:|---|
| Star Guardian (toutes saisons) | 19 « Star Guardian Season 1 », 20 « Star Guardian Season 2 », 119 « Star Guardian Season 3 », 161 « Star Guardian Season 4 » | 39 | 27 | atteint |
| PROJECT | 18 « PROJECT » | 33 | 28 | atteint |
| Program | 17 « Program » | 6 | 6 | atteint |
| Blood Moon | 12 « Blood Moon » | 25 | 23 | atteint |
| K/DA | 91 « K/DA » | 23 | 5 | **non atteint → `pinned` (T06)** |

Program (17) et PROJECT (18) sont deux lignes distinctes (scénario 2). Skins communs aux deux : 0.

## Star Guardian (toutes saisons)

| ID | Nom exact | Skins | Champions |
|---:|---|---:|---:|
| 19 | Star Guardian Season 1 | 7 | 5 |
| 20 | Star Guardian Season 2 | 9 | 5 |
| 119 | Star Guardian Season 3 | 6 | 4 |
| 161 | Star Guardian Season 4 | 17 | 16 |

Union : 39 skins, 27 champions (aucun skin n’est dans deux saisons : vérifié).

| skinId | Skin | Champion | Rareté | Loading |
|---:|---|---|---|---:|
| 9027 | Star Nemesis Fiddlesticks | Fiddlesticks | epic | [403](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Fiddlesticks_27.jpg) → [200](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/FiddleSticks_27.jpg) (G11) |
| 16007 | Star Guardian Soraka | Soraka | epic | [200](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Soraka_7.jpg) |
| 21015 | Star Guardian Miss Fortune | MissFortune | epic | [200](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/MissFortune_15.jpg) |
| 25050 | Star Nemesis Morgana | Morgana | epic | [200](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Morgana_50.jpg) |
| 37035 | Star Guardian Sona | Sona | epic | [200](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Sona_35.jpg) |
| 40007 | Star Guardian Janna | Janna | epic | [200](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Janna_7.jpg) |

## PROJECT

| skinId | Skin | Champion | Rareté | Loading |
|---:|---|---|---|---:|
| 11009 | PROJECT: Yi | MasterYi | legendary | [200](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/MasterYi_9.jpg) |
| 15072 | PROJECT: Sivir | Sivir | epic | [200](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Sivir_72.jpg) |
| 19016 | PROJECT: Warwick | Warwick | epic | [200](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Warwick_16.jpg) |
| 22008 | PROJECT: Ashe | Ashe | legendary | [200](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Ashe_8.jpg) |
| 24033 | PROJECT: Jax | Jax | epic | [200](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Jax_33.jpg) |
| 39016 | PROJECT: Irelia | Irelia | epic | [200](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Irelia_16.jpg) |

## Program

| skinId | Skin | Champion | Rareté | Loading |
|---:|---|---|---|---:|
| 7012 | Program LeBlanc | Leblanc | epic | [200](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Leblanc_12.jpg) |
| 16006 | Program Soraka | Soraka | epic | [200](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Soraka_6.jpg) |
| 53006 | iBlitzcrank | Blitzcrank | epic | [200](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Blitzcrank_6.jpg) |
| 127003 | Program Lissandra | Lissandra | epic | [200](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Lissandra_3.jpg) |
| 164001 | Program Camille | Camille | epic | [200](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Camille_1.jpg) |
| 267009 | Program Nami | Nami | epic | [200](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Nami_9.jpg) |

## Blood Moon

| skinId | Skin | Champion | Rareté | Loading |
|---:|---|---|---|---:|
| 4010 | Blood Moon Twisted Fate | TwistedFate | epic | [200](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/TwistedFate_10.jpg) |
| 9037 | Blood Moon Fiddlesticks | Fiddlesticks | epic | [403](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Fiddlesticks_37.jpg) → [200](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/FiddleSticks_37.jpg) (G11) |
| 11024 | Blood Moon Master Yi | MasterYi | epic | [200](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/MasterYi_24.jpg) |
| 13029 | Blood Moon Ryze | Ryze | epic | [200](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Ryze_29.jpg) |
| 15016 | Blood Moon Sivir | Sivir | epic | [200](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Sivir_16.jpg) |
| 23010 | Blood Moon Tryndamere | Tryndamere | epic | [200](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Tryndamere_10.jpg) |

## K/DA

| skinId | Skin | Champion | Rareté | Loading |
|---:|---|---|---|---:|
| 28006 | K/DA Evelynn | Evelynn | epic | [200](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Evelynn_6.jpg) |
| 84009 | K/DA Akali | Akali | epic | [200](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Akali_9.jpg) |
| 103015 | K/DA Ahri | Ahri | epic | [200](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Ahri_15.jpg) |
| 145014 | K/DA Kai'Sa | Kaisa | epic | [200](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Kaisa_14.jpg) |
| 147001 | K/DA ALL OUT Seraphine Indie | Seraphine | ultimate | [200](https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Seraphine_1.jpg) |

Sous-gammes citées par les tickets :

| Nom cherché | Ligne propre | Skins portant ce nom | Tous dans la ligne 91 |
|---|---|---|---|
| K/DA ALL OUT | aucune | 28015 K/DA ALL OUT Evelynn · 84032 K/DA ALL OUT Akali · 103028 K/DA ALL OUT Ahri · 145026 K/DA ALL OUT Kai'Sa · 145027 Prestige K/DA ALL OUT Kai'Sa · 147001 K/DA ALL OUT Seraphine Indie | oui |
| K/DA FIRESTARTER | aucune | 28065 K/DA FIRESTARTER Evelynn · 84102 K/DA FIRESTARTER Ignition Akali · 103097 K/DA FIRESTARTER Ahri · 145083 K/DA FIRESTARTER Kai'Sa | oui |

Tous les skins de la ligne 91 : 28006 K/DA Evelynn · 28007 Prestige K/DA Evelynn · 28015 K/DA ALL OUT Evelynn · 28031 Prestige K/DA Evelynn (2022) · 28065 K/DA FIRESTARTER Evelynn · 28066 K/DA Hitmaker Evelynn · 84009 K/DA Akali · 84013 Prestige K/DA Akali · 84032 K/DA ALL OUT Akali · 84060 Prestige K/DA Akali (2022) · 84102 K/DA FIRESTARTER Ignition Akali · 103015 K/DA Ahri · 103016 Prestige K/DA Ahri · 103028 K/DA ALL OUT Ahri · 103065 Prestige K/DA Ahri (2022) · 103097 K/DA FIRESTARTER Ahri · 145014 K/DA Kai'Sa · 145015 Prestige K/DA Kai'Sa · 145026 K/DA ALL OUT Kai'Sa · 145027 Prestige K/DA ALL OUT Kai'Sa · 145039 Prestige K/DA Kai'Sa (2022) · 145083 K/DA FIRESTARTER Kai'Sa · 147001 K/DA ALL OUT Seraphine Indie.

## Legacy (hors gammes, pour T06 étape 4 bis)

| Source | Skins hors base |
|---|---:|
| `skins.json` → `isLegacy: true` | 422 |
| Ligne 167 « Legacy » de `skinlines.json` | 82 |
| Dans les deux | 29 |

Les deux ne mesurent pas la même chose : voir `gaps.md` G08.

## Contrôle visuel (10 images)

Écrans de chargement à ouvrir et comparer au nom du skin. Le résultat de la relecture est consigné dans `tasks/done/T02-sources-politique.md`.

| # | skinId | Skin | Image |
|---:|---:|---|---|
| 1 | 50000 | Base skin | https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Swain_0.jpg |
| 2 | 50032 | Chosen of the Wolf Swain | https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Swain_32.jpg |
| 3 | 50033 | Prestige Chosen of the Wolf Swain | https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Swain_33.jpg |
| 4 | 105000 | Base skin | https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Fizz_0.jpg |
| 5 | 105015 | Prestige Fuzz Fizz | https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Fizz_15.jpg |
| 6 | 105025 | Prestige Fuzz Fizz (2022) | https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Fizz_25.jpg |
| 7 | 9027 | Star Nemesis Fiddlesticks | https://ddragon.leagueoflegends.com/cdn/img/champion/loading/FiddleSticks_27.jpg |
| 8 | 11009 | PROJECT: Yi | https://ddragon.leagueoflegends.com/cdn/img/champion/loading/MasterYi_9.jpg |
| 9 | 4010 | Blood Moon Twisted Fate | https://ddragon.leagueoflegends.com/cdn/img/champion/loading/TwistedFate_10.jpg |
| 10 | 28006 | K/DA Evelynn | https://ddragon.leagueoflegends.com/cdn/img/champion/loading/Evelynn_6.jpg |
