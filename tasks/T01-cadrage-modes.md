# T01 — Cadrer les six modes, le périmètre PC live et les règles d'identité

**Dépend de :** — · **Statut :** À faire

## Objectif
Figer la matrice des **six** modes (mode × entité × cardinalité) qui sert de contrat aux tests de T07.

## Périmètre
Les six modes, la clé de carte, la clé de brouillon, l'inclusion et l'exclusion des contenus. Pas d'UI.

## Entrées
Brief, prototype (`eligible`, `dkey`, `newDraft`), `data/catalog-import.json`.

## Sorties
`docs/regles.md` contenant la matrice ci-dessous validée, avec un exemple chiffré par ligne calculé sur le catalogue de T05.

| Mode (UI) | Entité éligible | Clé de carte | Cardinalité | Scope | Clé de brouillon |
|---|---|---|---|---|---|
| Full Collection | skin (bases incluses) | skinId | 1 carte par skinId | — | `full:all` |
| Best Skin per Champion | champion | championId | 1 carte par champion, affiche `choice[champ] ?? base` | — | `best:all` |
| Skin Lines | skin ∈ ∪ familles | skinId | union dédupliquée | familyIds triés | `lines:kda+project` |
| Single Champion | skin du champion | skinId | base + skins | [championId] | `single:Fizz` |
| Selected Champions | skin ∈ ∪ champions | skinId | somme exacte, 1 base par champion | championIds triés | `multi:Fizz+Swain` |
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

## Définition de terminé
`docs/regles.md` validé, toutes les hypothèses tranchées et notées.
