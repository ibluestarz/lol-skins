# T09 — Relier les six modes, la réserve et les sélecteurs (multigamme et rareté compris)

**Dépend de :** T04, T07 · **Statut :** Fait (vérifié)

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

---

## Livré (27/11/2026)

| Fichier | Contenu |
|---|---|
| `src/app/scopeUrl.ts` (+ test) | Périmètre ↔ URL, à la frontière du routage (D1) : `scopeSegment`, `editPath`, `selectPath`, `readScopeParam`, `decodeScope`. Alias Data Dragon triés par point de code (`/edit/multi/Fizz+Swain` ↔ `multi:50+105`), identifiants de famille et de rareté. Le décodage accepte toute casse, tout ordre, les doublons, les `key` numériques et les noms (« wukong » → `MonkeyKing`), et ne lève jamais d'exception. |
| `src/selector/selectorModel.ts` (+ test) | Modèle pur des sélecteurs : lignes par mode (familles `listed` ∪ brouillons ∪ `?scope=`, champions, raretés de Transcendent à Standard avec « N skins · M champions »), recherche `norm` (« KDA », « kaisa »), `toggle` (radio en Single), `resolvePick`, `initialPick`, aperçu (16 premières cartes au tri Rarity). |
| `src/selector/SelectorPage.tsx` + `Selector.css` | `/select/:mode` : liste à cases ou radios (vrais `input` dans des `label`, 56 px), recherche avec effacement, compteur de résultats, pastilles amovibles, compteur combiné (`role=status`, rebond à chaque total), aperçu de 16 vignettes, CTA « Create tier list » ou « Open tier list » (`aria-disabled` et aide tant que la sélection est vide). États : vide, sans résultat, source de gammes indisponible, chargement (squelette), erreur (Retry). Deux colonnes dès 860 px (résumé collant) ; en dessous, résumé collé en bas de l'écran. |
| `src/editor/ScopeBar.tsx` + `.css` | Pastilles du périmètre sous le titre de l'éditeur, retrait → brouillon voisin (existant, sinon créé par `carryOver`), toast avec Undo ; « Edit… », ou « Change… » et « Add champions… » en Single. |
| `src/editor/PoolToolbar.tsx` + `.css`, `poolState.ts` | Barre de la réserve : recherche, tri segmenté (A→Z, Z→A, Most skins, Skin name, Rarity ; radios natifs), filtre de rareté, « Group by champion » (modes par skin, désactivé avec le tri Rarity). État temporaire, jamais stocké. |
| `src/editor/Pool.tsx` | Groupes avec en-têtes (gemme et compteur pour la rareté, nom du champion), une liste par groupe, pagination « Show more » qui repart à 48 quand la vue change, fondu court des résultats (Web Animations, coupé si mouvement réduit), « No matching results » avec « Clear filters ». |
| `src/editor/Card.tsx`, `cardText.ts`, `cardBadge.ts` | Rareté en sous-titre des cartes de skin (Rare et Standard compris) ; badge de gamme en Skin Lines à plusieurs familles (contexte React, aussi dans le nom accessible) ; `translate="no"` sur les noms du catalogue. |
| `src/editor/EditorPage.tsx`, `src/data/CatalogGate.tsx` + `.css` | Tous les modes passent par l'éditeur. Le périmètre est décodé après le chargement : URL non canonique → redirection, identifiant inconnu → « This tier list can't be opened » + « Choose again ». Chargement et Retry du catalogue partagés avec les sélecteurs (`CatalogGate`, même contrat que T08 : `retryCatalog()` d'abord). |
| `src/editor/draftStore.ts` | `hasDraft`, `useDraftKeys` (CTA « Open », familles des brouillons), `openNeighbour` (jamais d'écrasement). |
| `src/domain/search.ts` | `PoolOptions.rarity` (une rareté ou `base`, sur le skin affiché). |
| `src/ui/chip.css`, `src/ui/search-field.css` | Pastilles et champ de recherche partagés par l'éditeur et les sélecteurs. |
| Routage | `src/pages/ModeRoutes.tsx` : sélecteur et éditeur chargés à la demande (12 kB pour le sélecteur) ; `ModePage.tsx` (« Coming soon ») supprimé. `src/home/modes.ts` prend `ModeId` et les titres dans `src/domain` (demande de T04). |
| Tests | `tests/e2e/selector.spec.ts` (E3, E4, E9 : 10 scénarios × 2 projets) ; 32 tests unitaires de plus (URL, modèle des sélecteurs, filtre de rareté, badge, sous-titre). |

## Remise en question du ticket et décisions

| # | Ticket ou design | Décision | Raison |
|---|---|---|---|
| C1 | `/edit/multi/Fizz+Swain` | Segment canonique lisible : alias triés par point de code, identifiants de famille et de rareté. Toute autre écriture redirige (`replace`) vers l'URL canonique ; un identifiant inconnu donne un message et un lien vers le sélecteur. | D1 et §8 : les alias restent dans l'URL, la clé de brouillon reste numérique. Une seule URL par brouillon. |
| C2 | État du sélecteur | La sélection vit dans `?scope=` (même écriture, navigation `replace`, sans défilement). | Rechargement, retour arrière et « Edit… » pré-rempli. |
| C3 | Retrait puis réajout | Retirer une pastille ouvre le brouillon voisin s'il existe, sinon le crée par `carryOver` ; le brouillon courant n'est jamais modifié. Le réajout passe par le sélecteur, dont le CTA devient « Open tier list ». Toast avec Undo (retour à l'URL précédente). | Scénario du ticket, identité D2, aucune perte. |
| C4 | Single = radios, mais Swain + Fizz − Fizz = `single:50` | Un brouillon Single propose « Change… » (radios) et « Add champions… » (sélecteur Selected pré-rempli). Le sélecteur Selected accepte un seul champion et ouvre alors `single:<id>`, en le disant. | Sinon le réajout de Fizz est impossible depuis `single:50`. |
| C5 | Filtres temporaires | Recherche, tri, filtre et groupement dans l'état local de l'éditeur, remis à zéro par brouillon (`<Editor key={draftKey}>`). Recherche différée (`useDeferredValue`). | « Les filtres de la réserve restent temporaires », saisie fluide sur 2 140 cartes. |
| C6 | design.md cite un **filtre de rareté**, pas le ticket | Ajouté (`<select>` natif, raretés du périmètre seulement, plus « Base skins »). | design.md fait foi pour le produit. En Skin Rarity Mythic, seul « Mythic » est proposé : preuve visible qu'aucune base n'est éligible. |
| C7 | Étape 6 : rareté en sous-titre | Cartes de skin : sous-titre = rareté (Rare et Standard compris, qui n'ont pas de gemme). Bases : « Base skin ». Best : skin choisi (la gemme donne la rareté). Le sélecteur de skin relève de T10, dont le ticket prévoit déjà la rareté. | 96 × 120 px ne laissent qu'une ligne de sous-titre. |
| C8 | « Badges de famille » | En Skin Lines à 2 familles ou plus, badge en haut à gauche (« +N » si plusieurs familles cochées), placé **après** la légende dans le DOM pour que le texte visible suive le nom accessible. | axe (`label-content-name-mismatch`, WCAG 2.5.3) l'exigeait. |
| C9 | « au-dessus du seuil, plus celles d'un brouillon existant » | `listed` ∪ familles des brouillons de la session ∪ familles de `?scope=`, marquées « below 6 champions ». | D10. T11 étendra aux brouillons stockés (même `useDraftKeys`). |
| C10 | Garde-fou T04 « no non-English text » contre « La Ilusión » (famille proposée) | Les noms du catalogue portent `translate="no"` (un nom propre ne se traduit pas), et le garde-fou ignore ces nœuds. Il lit aussi le texte masqué (`textContent`), donc il est plus strict qu'avant sur l'UI. Convenu avec T04 et T01. | Le garde-fou vise les textes de l'interface, pas les données Riot. |
| C11 | E3, E4, E9 non définis (`docs/recette.md` absent) | Définis dans `selector.spec.ts` : E3 Skin Lines, E4 Single et Selected (recherche, retrait, restauration, redirections), E9 Skin Rarity et tri Rarity. | Pour T13. |
| C12 | Barre de la réserve « collante » (design.md) | Collante sur desktop et tablette. **Sous 700 px, elle défile avec la page** : avec la recherche, le tri plein écran et le filtre, elle ferait environ 230 px, soit près d'un tiers d'un écran de 360 × 800. | Lisibilité de la réserve sur mobile. À revoir en T13 avec les maquettes mobiles si elles arrivent. |
| C13 | Test clavier T08 (« arrow down… ») instable en CI après T09 | Cause : Espace soulevait la carte pendant le défilement doux du déplacement précédent (page plus haute, CI plus lent), et dnd-kit mesurait des rangs encore en mouvement. Le test attend désormais une page immobile (`liftWithKeyboard`). Avant : 1 échec sur 3 en CI ; après : 24/24. | Le test simulait une frappe plus rapide qu'un humain. Le cas réel (Espace pendant un défilement) est noté pour T13. |

Les maquettes canvas (Lines-Select, Lines-Editor, Multi-SwainFizz, Mobile-Select) manquent toujours (G01) : la référence visuelle reste `design/claude/design.md` et les composants de T04 et T08.

## Vérification (27/11/2026)

- `pnpm test` : 308 tests verts (32 de plus). Couverture mesurée (domaine, `dnd.ts`, `cardText.ts`, `scopeUrl.ts`, `selectorModel.ts`) : 99,8 % instructions, 96,2 % branches, 100 % fonctions et lignes ; `scopeUrl.ts` à 100 %.
- `tests/e2e/selector.spec.ts` sur `desktop-1440` et `mobile-360` :
  - **E3** : « KDA » trouve K/DA ; CTA vide refusé avec aide ; Star Guardian + PROJECT → « 72 skins · 50 champions » → `/edit/lines/project+star-guardian`, **72 cartes, 72 clés distinctes**, badges visibles et lus, rareté en sous-titre ; « Edit… » rouvre la sélection avec « Open tier list ». Une seule famille : ni badge ni retrait.
  - **E4** : Single en radios (Swain remplace Fizz) → `/edit/single/Fizz`, 14 cartes. Swain + Fizz → `/edit/multi/Fizz+Swain`, 2 Swain en S et 1 Fizz en A ; recherche « Fizz » : S inchangé, URL et pastilles inchangées. **Retrait de Fizz** → `/edit/single/Swain`, S repris, A vide, toast « 2 ranked cards kept », recherche remise à zéro ; « Add champions… » → Fizz → « Open tier list » → **S et A restaurés à l'identique**. Group by champion (Fizz, Swain), verrou avec le tri Rarity, « No matching results » puis « Clear filters ». Redirections `swain+105` → `Fizz+Swain`, `wukong` → `single/MonkeyKing` ; « Nobody » expliqué.
  - **E9** : 8 raretés ; Mythic → « 173 skins · 99 champions » → 173 cartes, toutes « Mythic », filtre limité à Mythic. Full + tri Rarity : Transcendent, Exalted, Ultimate, Mythic… en tête, Base skins en dernier (vu sur Swain), **rangs inchangés** ; « mythic » trouve 174 cartes (173 + Mythic Cassiopeia) ; filtre « Base skins ».
  - axe (WCAG 2.2 AA, aucun écart grave ou critique) sur les sélecteurs Skin Lines et Skin Rarity et sur l'éditeur groupé par rareté, dans les deux thèmes.
- `CI=1 pnpm check` (lint, typecheck, test, catalog:validate, catalog:check-families, build, E2E) : vert, sans reprise. 112 E2E passés, 8 ignorés à dessein. Tests clavier répétés 6 fois en CI (24/24).
- Revue visuelle (captures Playwright) des sélecteurs Lines, Single, Multi et Rarity, de l'éditeur (pastilles, barre, groupes, badges), en sombre et en clair, à 1440 et 360 px.

## Pour les tickets suivants

- **T10** : `CardBadgeContext` et `cardLabel(mode, view, place, badge)` sont prêts. En `best`, le filtre de rareté et le tri Rarity suivent déjà le skin choisi. Afficher la rareté dans le SkinPicker (étape 6 de T09).
- **T11** : `draftStore` expose `hasDraft`, `useDraftKeys` et `openNeighbour` ; brancher le stockage derrière eux pour que le CTA « Open tier list » et les familles des brouillons survivent au rechargement. Les badges « Draft: N ranked » de l'accueil (`ModeCard.draftCount`) attendent ce stockage.
- **T12** : `selectorRows` et `previewOf` sont mémoïsés par catalogue ; précharger `loadCatalog()` depuis l'accueil profite aussi aux sélecteurs.
- **T13** : E3, E4 et E9 sont dans `tests/e2e/selector.spec.ts`. À vérifier à la main : Espace pressé pendant un défilement doux (C13), barre de réserve non collante sous 700 px (C12), lecteurs d'écran sur le tri segmenté et le résumé du sélecteur.


## Alignement sur la maquette (28/11/2026)

Les vues « Skin Lines selector », « Skin Rarity selector », « Mobile — champion selector » et les éditeurs à périmètre remplacent la mise en page de T09 (`design/claude/LEAGUE OF SKINS.html`) :

- **Sélecteurs** : lien « All tier lists », panneau « Find a skin line » (liste à cases, gammes de la plus large à la plus étroite, « 27 champions · 39 skins »), panneau « Your selection » (pastilles amovibles, « 72 skins across 2 skin lines », 16 vignettes avec badge de gamme ou de rareté, « + 56 more in this selection », bouton « Create tier list » ou « Open tier list », note sur les brouillons voisins). Raretés sans skin masquées.
- **Barre de périmètre** : « Edit skin lines », « Edit champions », « Change champion », « Edit rarities ». « Add champions » est gardé pour Single Champion (C4).
- **Réserve** : tri et filtre de rareté en listes déroulantes (C6 confirmé ; toutes les raretés, puis « Base skins »). « Group by champion » est masqué en mode Best et avec le tri Rarity. La barre colle en bas de l'écran au-dessus de 700 px et défile avec la page en dessous (C12 confirmé).
- **Badge de gamme** : « Star Guardian · PROJECT » (toutes les gammes cochées), en tête du nom accessible (C8 revu : ordre visible = ordre du nom, même sans sous-titre sous 700 px).
- E3, E4 et E9 gardent leurs assertions, adaptées aux nouveaux libellés.
