# T09 — Relier les six modes, la réserve et les sélecteurs (multigamme et rareté compris)

**Dépend de :** T04, T07 · **Statut :** À faire

## Objectif
Chaque carte de l'accueil ouvre son parcours. Les sélecteurs définissent le périmètre, et les filtres de la réserve restent temporaires.

## Périmètre
Routes `/select/:mode` et `/edit/:mode/:scope?`, `Selector` (cases ou radios, pastilles, compteur, aperçu, CTA), barre de périmètre dans l'éditeur, réserve (recherche, tri, groupement, compteur, états vides, « Show more »).

## Entrées
Vues Lines-Select, Lines-Editor, Multi-SwainFizz et Mobile-Select du canvas.

## Sorties
Composants et routes. L'URL encode le périmètre canonique (`/edit/multi/Fizz+Swain`).

> Note de T08 : l'éditeur existe (`src/editor/Editor.tsx`, `<Editor catalog selection />`). `EditRoute` ne l'ouvre encore que pour `full` et `best` : il reste à décoder `:scope` en `Selection` pour les autres modes. La barre collante de la réserve attend la recherche, le tri, le filtre et le groupement dans la prop `toolbar` de `Pool`, et `Pool` affiche encore une liste à plat (afficher `view.groups` avec leurs en-têtes). Voir « Pour les tickets suivants » dans `done/T08-tableau-deplacements.md`.

## Étapes
1. Sélecteur de gammes : familles au-dessus du seuil, plus celles d'un brouillon existant. Compteur, case, pastilles amovibles. Recherche qui accepte « KDA ».
2. Single : radios. Selected : cases. Skin Rarity : cases, de Transcendent à Standard, avec « N skins · M champions ». Le compteur combiné vient de `eligibleKeys`.
3. CTA « Create tier list » ou « Open tier list », actif dès que la sélection est valide.
4. Éditeur : pastilles du périmètre (retrait = ouvrir ou créer le brouillon voisin), lien « Edit… ».
5. Réserve : recherche insensible aux accents et à la casse (la rareté est cherchable : « mythic »), tris A→Z, Z→A, nombre de skins, nom de skin et **Rarity** dans tous les modes. Le tri Rarity groupe la réserve par rareté décroissante, bases en dernier ; en mode Best, il utilise la rareté du skin choisi. « Group by champion » dans les modes par skin (hors tri Rarity) ; « All ranked » ou « No matching results ».
6. La rareté est affichée sur chaque carte de skin (sous-titre) et dans le sélecteur de skin.

## Scénarios
- Étant donné Star Guardian + PROJECT cochées, quand je crée la liste, alors j'ai une seule liste sans doublon et des badges de famille.
- Étant donné Swain + Fizz et une recherche « Fizz », alors les cartes Swain déjà classées ne bougent pas et la sélection ne change pas.
- Étant donné Swain + Fizz, quand je retire Fizz puis le réajoute, alors le brouillon Swain + Fizz est restauré.
- Étant donné le mode Skin Rarity avec Mythic coché, alors la liste contient exactement les skins Mythic hors base (173 sur l'import du 27/11).
- Étant donné le mode Full et le tri Rarity, alors la réserve commence par Transcendent puis Exalted, Ultimate, Mythic… et finit par Base skins, sans changer les rangs.

## Vérification
Playwright E3, E4 et E9.

## Définition de terminé
Star Guardian + PROJECT dans un même classement sans doublons. Mode Skin Rarity et tri Rarity testés. Ajout, retrait et restauration testés.
