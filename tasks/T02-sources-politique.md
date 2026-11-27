# T02 — Vérifier les sources, la politique de publication et les visuels

**Dépend de :** T01 · **Statut :** À faire

## Objectif
Prouver que les sources fournissent ce qu'il faut pour Swain, Fizz et les familles de référence, et que l'usage prévu respecte les règles de Riot.

## Périmètre
Data Dragon, CommunityDragon, politiques Riot (General Policies, Legal Jibber Jabber), droits d'usage des splash arts.

## Entrées
- https://developer.riotgames.com/docs/lol#data-dragon
- https://developer.riotgames.com/policies/general
- https://www.riotgames.com/fr/mentions-legales
- https://communitydragon.org/docs/assets
- `champions/50.json` (Swain) et `skinlines.json` (CommunityDragon)

## Sorties
- `reports/sample-swain-fizz.json` : skins Data Dragon (id, num, name) et CommunityDragon (id, skinLines) côte à côte.
- `reports/skinline-proof.md` : IDs réels de Star Guardian (toutes saisons), PROJECT, Program, Blood Moon, K/DA, K/DA ALL OUT, K/DA Firestarter (si présent).
- `reports/gaps.md` : registre des écarts (skins manquants, noms divergents, numéros à trous).
- `docs/policy.md` : texte légal en vigueur recopié depuis la source, contraintes (gratuit, pas de monétisation), statut d'enregistrement.

## Étapes
1. Télécharger la dernière version Data Dragon et les fiches Swain et Fizz.
2. Comparer avec l'extrait de démo. Compléter Swain (dont « Chosen of the Wolf » si l'entrée existe) et Fizz.
3. Relever les IDs de gammes et contrôler 6 skins réels par famille proposée.
4. Recopier les politiques et le texte légal exacts. Noter les points flous à poser à Riot.

## Scénarios
- Étant donné la fiche Swain, quand je liste `skins[]` sans chromas, alors chaque entrée a un `num` et une image `loading` qui répond 200.
- Étant donné `skinlines.json`, quand je cherche « Program » et « PROJECT », alors j'obtiens deux IDs distincts.

## Vérification
`pnpm tsx scripts/probe-sources.ts` produit les trois rapports. Contrôle visuel de 10 images.

## Définition de terminé
Rapports présents et relus, écarts numérotés, texte légal validé pour l'UI.
