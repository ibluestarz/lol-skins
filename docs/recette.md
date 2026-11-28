# Recette

## 0. Ce qui a été vérifié sur le prototype (27/11/2026)

Tests exécutés en Node sur la logique du composant (`renderVals` et actions), DOM simulé, **avec le catalogue importé** (173 champions, 2 140 entrées) :

| Vérification (catalogue réel) | Résultat |
|---|---|
| Sélecteur Swain : 11 entrées, base en premier | OK |
| Swain + Fizz = 25 entrées (11 + 14), 2 bases | OK |
| Star Guardian (39 skins) ∪ PROJECT (33 skins) = 72, sans Program | OK |
| Les 106 familles cibles listées avec le bon nombre de champions ; K/DA (5 champions) épinglé | OK |
| Skin Rarity : Mythic = 173 skins (99 champions), tous Mythic, aucune base ; Ultimate + Mythic = 180 | OK |
| Tri Rarity (Full) : groupes Transcendent 3, Exalted 5, Ultimate 7, Mythic… ; Swain : Mythic → Epic → Standard → Base | OK |
| Full : classés + réserve = 2 140 | OK |

Les premiers tests (avant l'import) :

| Vérification | Résultat |
|---|---|
| 20 presets rendus sans erreur (accueil, éditeur, sélecteurs, mobile, 8 états) | OK |
| Best : recherche « swain » → 1 carte « Swain / Base skin » ; sélecteur = 8 entrées, base en premier, base cochée | OK |
| Choix Hextech, Swain + Fizz glissés en S ; Swain n'est plus en réserve | OK |
| Remplacement par Crystal Rose : Swain reste S, 1 sur 2 ; toast « Position unchanged » ; Undo rétablit Hextech | OK |
| Unicité des clés après déplacements | OK |
| Rechargement (localStorage simulé) : S = Swain (Hextech), Fizz ; toast « Draft restored » | OK |
| Multi Swain + Fizz = 19 entrées, 2 bases ; retrait de Fizz → reprise des placements communs ; réajout → brouillon restauré ; clé indépendante de l'ordre | OK |
| Lines SG (9) ∪ PROJECT (9) = 18, sans Program | OK |
| Seuil 6 champions : SG, PROJECT, Blood Moon listés ; Program (2) masqué ; K/DA (5 champions) listé car épinglé | OK |
| Single : Fizz → Swain → Fizz conserve le travail ; uniquement des skins Fizz | OK |
| Full : 2 skins de Swain dans 2 rangs ; classés + réserve = total | OK |
| Suppression d'un rang rempli : confirmation, cartes en réserve, Undo | OK |
| Recherche « KAI SA » → Kai'Sa ; « kda » trouve les 9 K/DA | OK |

Après la refonte et les icônes de rareté (27/11) :

| Vérification | Résultat |
|---|---|
| Tous les emplacements de données de l'interface sont alimentés par le code (aucun manquant) | OK |
| Accueil : Best Skin per Champion en premier (grande carte), Skin Rarity en bandeau | OK |
| Glisser : emplacement fantôme avant la carte visée, ou en fin de rang | OK |
| Galerie Swain : 11 cartes, l'aperçu suit le survol, « Current choice » sur le skin actuel | OK |
| Icônes : masque pour la base, aucune icône pour Rare et Standard, icône de la rareté pour les autres | OK |

**Non vérifié** : affichage réel des splash arts Data Dragon dans le canvas, lisibilité des noms sur les illustrations, rendu visuel dans le canvas, contraste mesuré à l'outil, lecteur d'écran réel, glisser-déposer tactile, Safari iOS. À faire en T13.

## 1. Tests de bout en bout (Playwright, T13)

| # | Étant donné | Quand | Alors |
|---|---|---|---|
| E1 | Mode Best, Swain et Fizz en réserve | Choisir Hextech pour Swain, glisser en S, choisir Crystal Rose depuis S | Une seule carte Swain, en S position 1. Fizz inchangé. L'ordre survit au rechargement |
| E2 | Mode Full | Placer Swain Hextech en S et Swain Tyrant en C | Deux cartes Swain dans deux rangs. Classés + réserve (sans filtre) = total du périmètre |
| E3 | Mode Selected, Swain + Fizz | Compter, retirer Fizz, le réajouter, puis chercher « Fizz » | Nombre = somme exacte des deux catalogues. Le brouillon d'origine revient. La recherche ne modifie ni la sélection ni les cartes classées |
| E4 | Single Fizz avec travail ; Skin Lines | Passer à Swain puis revenir ; cocher Star Guardian + PROJECT | Travail Fizz conservé. Union par ID sans doublon. Program absent |
| E5 | Viewport 360 × 780, puis clavier seul | Ouvrir « Move to… » sur une carte, viser le dernier rang hors écran, changer la position, valider, fermer | Carte déplacée, annonce `aria-live`, focus revenu sur la carte, aucun défilement horizontal |
| E6 | Stubs réseau / stockage | Image en 404, gammes en 503, recherche « Teemo », `localStorage.setItem` qui lève une erreur | Carte nommée « Image unavailable ». Bandeau de repli des gammes avec date et couverture. « No matching results ». « Not saved — browser storage is unavailable ». Travail en mémoire intact |
| E7 | Catalogue de test v2 : +1 skin, 1 renommé, 1 supprimé | Ouvrir un brouillon v1 | Le nouveau skin est en réserve. Le renommé garde sa place sous son nouveau nom. Le supprimé apparaît en « Unavailable entry ». Une synchro invalide laisse v2 servie |
| E8 | `/` desktop puis mobile | Parcourir les 6 modes, revenir via le nom du site, basculer Dark → Light pendant un classement, recharger, rouvrir le sélecteur | Les 6 modes sont en anglais. Chaque brouillon est repris. Thème et classement sont conservés |
| E9 | Mini-catalogue : famille A = 5 champions (12 skins), famille B = 6 champions, variantes K/DA (5 champions) dont un ID présent deux fois | Ouvrir le sélecteur ; cocher B + K/DA dans les deux ordres | A masquée, B visible, K/DA visible (épinglé) et compté sans doublon. Même cartes, même compteur, même brouillon |
| E12 | Mode Skin Rarity | Cocher Mythic, créer, puis ajouter Ultimate, puis le retirer | Seulement des skins Mythic hors base. Ajout : union. Retrait : retour au brouillon Mythic |
| E13 | N'importe quel mode, tri Rarity | Trier, classer une carte, changer de tri | Réserve groupée par rareté décroissante, bases en dernier ; les rangs ne bougent jamais |
| E11 | Catalogue réel du patch figé | `pnpm catalog:check-families` | Les 106 familles de `data/target-families.json` sont listées, ou chaque écart est justifié dans `reports/families-diff.md` |
| E10 | CI simulée : patch N+1, puis gammes publiées en retard | Trois passages planifiés | Passage 1 : skin ajouté sans famille. Passage 2 : rattachement à la famille. Passage 3 : aucun changement, aucun déploiement |

### Correspondance avec les tests existants (28/11/2026)

| # | Couvert aujourd'hui par | Reste à faire (T13) |
|---|---|---|
| E1 | `tests/e2e/skin-picker.spec.ts` (choix, place inchangée, Undo) et `persistence.spec.ts` (rechargement) | Enchaîner Hextech puis Crystal Rose dans un seul parcours |
| E2 | — | À écrire |
| E3 | `selector.spec.ts` (E4 dans ce fichier : Swain + Fizz, retrait puis réajout, recherche) | Renuméroter selon ce document |
| E4 | `selector.spec.ts` (Single Fizz, Skin Lines Star Guardian + PROJECT, 72 cartes) | Passer de Fizz à Swain puis revenir |
| E5 | `editor.spec.ts` (Move to…, rang hors écran, focus, annonce, pas de défilement horizontal) | — |
| E6 | `persistence.spec.ts` (`setItem` qui lève une erreur), `editor.spec.ts` (« No matching results »), image en échec gérée par `Card.tsx` | Image en 404 vérifiée ; bandeau des gammes en 503 : relève de T14 (le site lit des gammes figées dans le catalogue publié, sans source en direct) |
| E7 | `persistence.spec.ts` (catalogue 16.24.1 : skin ajouté en réserve, skin retiré en « Unavailable entry », choix gardés) | Skin **renommé** qui garde sa place (la clé est l'ID : comportement acquis, test à ajouter) ; « une synchro invalide laisse v2 servie » relève de T14 |
| E8 | `home.spec.ts`, `theme.spec.ts`, `persistence.spec.ts` (thème et brouillon après rechargement) | Parcours complet des 6 modes |
| E9 | `selector.spec.ts` (Skin Rarity Mythic) et `scripts/catalog/families.test.ts` (seuil, K/DA épinglé) | Mini-catalogue décrit ci-dessus |
| E11 | `pnpm catalog:check-families` (107 familles mesurées en T06, et non 106) | — |
| E12, E13 | `selector.spec.ts` (tri Rarity, rangs intacts) | Ajout puis retrait d'Ultimate |
| E10 | — | T14 |

## 2. Recette manuelle

- Accueil : les 6 modes au clavier (Tab, Entrée) et au toucher. Le nom du site ramène à l'accueil sans perte.
- Les deux thèmes : menus, dialogues, toasts, états vides et contrastes vérifiés à l'outil (axe + mesure manuelle des textes de 11–12 px).
- Rang de 300+ cartes (mode Full, tout en S) : défilement fluide, « Show more » dans la réserve, mesures consignées (T12).
- Lecteur d'écran : VoiceOver iOS et NVDA. Annonces des déplacements, nom des dialogues, état de sauvegarde.

## 3. Journal

| Date | Version | Testeur | Résultat | Écarts |
|---|---|---|---|---|
| 2026-11-27 | prototype canvas | Claude (Node) | §0 OK | Visuel et tactile non testés |
