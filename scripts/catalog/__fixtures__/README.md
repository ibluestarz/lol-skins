# Fixture réduite de la synchro (T05)

Extrait **réel** de Data Dragon `16.23.1` (`en_US`) et de CommunityDragon `16.23`, limité à quatre champions et aux champs lus par `scripts/catalog/build.ts` et `families.ts` (T06 : `rarity`, `isLegacy`, `skinLines` dans `cd-skins.json`). `cd-skinlines.json` est le `skinlines.json` complet (230 lignes, `id` et `name` seulement), pour que la table réelle `scripts/family-map.json` s'y vérifie sans écart.

| Champion | Ce qu'il couvre |
|---|---|
| Swain (50) | `num` à trous (0–4, 11, 12, 21, 32, 33, 42), chromas (`parentSkin`) |
| Fizz (105) | `num` à trous, variantes vendues séparément (`105015`, `105025`) |
| Fiddlesticks (9) | casse historique `FiddleSticks` de 7 images (gaps G11, `scripts/overrides.json`) |
| Seraphine (147) | paliers internes `147002`, `147003` exclus (`questSkinInfo.tiers` de `147001`, T01 D3) |

`cd-skins.json` contient aussi une entrée CommunityDragon seule (`60…`, « Classic »), exclue (T01 D4). `versions.json` est tronqué. Ne pas éditer à la main : régénérer depuis les sources figées si le schéma change.
