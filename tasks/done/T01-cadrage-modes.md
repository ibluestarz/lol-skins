# T01 — Cadrer les six modes, le périmètre PC live et les règles d'identité

**Dépend de :** — · **Statut :** Fait (vérifié)

## Objectif
Figer la matrice des **six** modes (mode × entité × cardinalité) qui sert de contrat aux tests de T07.

## Périmètre
Les six modes, la clé de carte, la clé de brouillon, l'inclusion et l'exclusion des contenus. Pas d'UI.

## Entrées
Brief, prototype (`eligible`, `dkey`, `newDraft`), `data/catalog-import.json`. *Indisponibles pendant T01 : remplacés par Data Dragon 16.23.1 et CommunityDragon 16.23 figés.*

## Sorties
`docs/regles.md` contenant la matrice ci-dessous validée, avec un exemple chiffré par ligne calculé sur un instantané figé des sources (T05 dépend de T01 : il ne peut pas servir de base). Implémentation de référence `scripts/rules-examples.mjs` et fixture `reports/rules-examples.json`, que T07 recalcule sur le catalogue de T05.

| Mode (UI) | Entité éligible | Clé de carte | Cardinalité | Scope | Clé de brouillon |
|---|---|---|---|---|---|
| Full Collection | skin (bases incluses) | skinId | 1 carte par skinId | — | `full:all` |
| Best Skin per Champion | champion | championId | 1 carte par champion, affiche `choice[champ] ?? base` | — | `best:all` |
| Skin Lines | skin hors base ∈ ∪ familles | skinId | union dédupliquée | familyIds triés (point de code) | `lines:kda+project` |
| Single Champion | skin du champion | skinId | base + skins | [championId] | `single:105` |
| Selected Champions | skin ∈ ∪ champions | skinId | somme exacte, 1 base par champion | championIds triés (numérique ; 1 seul → `single`) | `multi:50+105` |
| Skin Rarity | skin hors base dont la rareté ∈ raretés cochées | skinId | union dédupliquée (une rareté par skin) | rarityIds triés | `rarity:mythic+ultimate` |

## Étapes
1. Relire la matrice, trancher les hypothèses 1 à 5 de `CLAUDE.md`.
2. Définir l'inclusion : entrées `skins[]` Data Dragon du PC live. Exclusion : chromas, PBE, Wild Rift, transformations internes.
3. Écrire 3 exemples par mode (Swain, Fizz, Star Guardian + PROJECT).

## Scénarios
- Étant donné Swain + Fizz, quand je calcule le périmètre, alors il vaut |Swain| + |Fizz| et contient 2 bases.
- Étant donné `multi` avec [Swain, Fizz] puis [Fizz, Swain], alors la clé de brouillon est identique.

## Vérification
Relecture par Tristan, puis exemples recalculés automatiquement en T07.

## Résultat
- `docs/regles.md` : matrice validée, périmètre PC live (9 287 → 2 140 entrées), invariants, grammaire de clé, raretés, 15 exemples chiffrés, décisions D1–D10, reprises T05–T11.
- `node scripts/rules-examples.mjs --out reports/rules-examples.json` : 19 contrôles verts, sortie déterministe (octet pour octet).
- Écarts au ticket : clés numériques (D1), `multi` à 1 champion = `single` (D2), exemples sur instantané figé et non sur T05, hypothèses de `CLAUDE.md` (absent) remplacées par les décisions D1–D10.

## Définition de terminé
`docs/regles.md` validé, toutes les hypothèses tranchées et notées.
