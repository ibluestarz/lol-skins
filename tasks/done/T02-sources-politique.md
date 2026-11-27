# T02 — Vérifier les sources, la politique de publication et les visuels

**Dépend de :** T01 · **Statut :** Fait (vérifié)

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

## Résultat
- `node scripts/probe-sources.ts [--cache <dir>]` : **56 contrôles verts**, sortie déterministe (deux passages, avec et sans cache, identiques octet pour octet). Il produit `reports/sample-swain-fizz.json`, `reports/skinline-proof.md` et `reports/gaps.md` (G01–G11), et contrôle `docs/policy.md` face aux pages en ligne.
- Scénario 1 : Swain (11) et Fizz (14), chaque entrée sans chroma a un `num`, et ses images loading et splash répondent 200. « Chosen of the Wolf » existe : `50032`, et son Prestige `50033`.
- Scénario 2 : Program = 17, PROJECT = 18, aucun skin commun.
- Gammes relevées par nom exact, sans autre ligne au même motif : Star Guardian 19, 20, 119, 161 (39 skins, 27 champions) ; PROJECT 18 (33, 28) ; Program 17 (6, 6, pile au seuil) ; Blood Moon 12 (25, 23) ; K/DA 91 (23, 5, donc `pinned`). Au moins 6 skins réels contrôlés par famille.
- Audit des images : les 4 280 URL loading + splash du catalogue ont été testées. 7 échouent (403), toutes de Fiddlesticks, et la casse historique `FiddleSticks` répond 200 pour chacune (G11).
- Contrôle visuel des 10 images de `skinline-proof.md` : conforme pour les 10. Swain 32 et 33 ont été comparés aux écrans de chargement CommunityDragon du même `skinId` (images identiques, descriptions cohérentes). Fizz 15 et 25 ont la même illustration avec un cadre différent : ce sont bien deux produits (T01). L'écran de chargement inclut un cadre de Prestige, ce que T05 et T10 doivent prendre en compte pour les cartes.
- `docs/policy.md` : textes Riot recopiés mot pour mot (30 citations vérifiées automatiquement), deux mentions UI validées, statut « non enregistré au 27/11/2026 » déclaré par Tristan, contraintes C1–C9, questions R1 et Q1–Q5 à poser à Riot.

### Écarts au ticket (revue senior)
- **Deux mentions légales, pas une.** Legal Jibber Jabber §6 impose un second avis en plus de la mention des General Policies. Les deux sont validées pour l'UI (`docs/policy.md` §3).
- **Risque sur le nom (R1).** LJJ §5 interdit les noms de domaine et comptes qui utilisent une marque Riot, et « League » renvoie directement à *League of Legends*. Aucun domaine ni compte ne doit être réservé avant la réponse de Riot.
- **K/DA ALL OUT et FIRESTARTER n'existent pas comme lignes** : tout est dans la ligne 91 (G07). L'étape 3 de T06 se réduit à `kda` = 91.
- **Legacy** : `isLegacy` (422) et la ligne 167 « Legacy » (82) ne mesurent pas la même chose (G08). Recommandation pour T06 : `isLegacy`.
- **La règle « URL = alias + num » de T05 est fausse pour Fiddlesticks** (G11). T05 doit tester chaque URL par HEAD et corriger par `overrides.json`, jamais en devinant.
- **Images non versionnées** (G05) et **mode League Classic** (`data/*/mode/classic`, G06), à l'origine des 41 entrées « Classic » de CommunityDragon : T05 ne lit jamais `mode/`.
- **Commande** : `pnpm tsx` n'existe pas encore (T03). Le script est en TypeScript effaçable, sans dépendance, et s'exécute aujourd'hui avec `node scripts/probe-sources.ts` (Node ≥ 22.18). T03 doit ajouter `"probe:sources": "tsx scripts/probe-sources.ts"` et inclure `scripts/` dans le typecheck, avec `allowJs` pour l'import de `rules-examples.mjs`. Le typecheck strict n'a pas pu être lancé sans `package.json`.
- **Extrait de démo absent** (G01) : la comparaison s'est faite contre la fixture T01. Au lieu de « 6 skins par famille », l'audit couvre toutes les images du catalogue.
- Le contrôle de « Chosen of the Wolf » vise `50032` et `50033`, présents dans les deux sources. Aucun complément n'a été nécessaire pour Swain ni pour Fizz.

## Définition de terminé
Rapports présents et relus, écarts numérotés, texte légal validé pour l'UI.
