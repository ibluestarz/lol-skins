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

### Correspondance avec les tests (T13, 28/11/2026)

Les titres des tests reprennent ces numéros. Outils partagés : `tests/e2e/support/` (sélecteurs, actions, audit axe, catalogues de test). Les illustrations distantes sont bouchonnées par défaut : la CI ne dépend plus du réseau. **T14** : les tests servent un catalogue figé (16.23.1, `tests/fixtures/`), pour qu'un patch publié automatiquement ne change ni les attentes ni les références visuelles ; `E2E_CATALOG=live` (parcours `@smoke` de la publication) teste le catalogue réellement publié, sans aucun compte en dur.

| # | Test | Notes |
|---|---|---|
| E1 | `journeys.spec.ts` « E1 — Best, chained » (Hextech depuis la réserve → S → Crystal Rose depuis S → rechargement) ; `skin-picker.spec.ts` (Undo, Échap, galerie) | |
| E2 | `journeys.spec.ts` « E2 — Full Collection » | Classés + réserve = total du catalogue servi (2140 avec le catalogue figé) |
| E3 | `selector.spec.ts` « E3 / E4 » (Swain + Fizz, recherche, retrait puis réajout) | |
| E4 | `selector.spec.ts` « E4 — Single » (Fizz → Swain → Fizz) et « E4 — Skin Lines » (Star Guardian + PROJECT = 72, sans Program) | |
| E5 | `editor.spec.ts` (clavier, Move to…, rang hors écran, focus, annonce, pas de défilement horizontal) | |
| E6 | `persistence.spec.ts` « E6 — image unavailable » (404) et « E6 — storage unavailable » ; `editor.spec.ts` (« No matching results », catalogue en 503) ; `selector.spec.ts` « E6 — skin line source unavailable at sync time » (bandeau de la maquette, date de la dernière table vérifiée, liste utilisable, axe) et vue 23 de `visual.spec.ts` | T14 : le site ne lit aucune source de gammes en direct ; un 503 de `skinlines.json` à la synchro publie avec la dernière table vérifiée (`namesVerified: false`). Synchro : `sync.test.ts` (503 sur contenu inchangé = rien de republié ; sur nouveau contenu = publié avec repli) et étape 5 de `pnpm catalog:rehearsal` |
| E7 | `persistence.spec.ts` « E7 » : ajouté en réserve, **renommé à sa place sous son nouveau nom**, supprimé en « Unavailable entry », choix gardés | « Une synchro invalide laisse v2 servie » (T14) : `sync.test.ts` (base manquante → `failed`, `current.json` et catalogue inchangés) et étape 4 de `pnpm catalog:rehearsal` (le staging sert toujours l'état précédent) |
| T20 | `collectibles.spec.ts` (« Date added » dans les deux sens, inconnus en dernier, rang inchangé, infobulle) ; `install.spec.ts` (logo de l'onglet et de la barre, icônes de l'application) ; `added.test.ts` ; `domain/collectibles.test.ts` | La tolérance des captures (1 % des pixels) ne voit pas un changement limité à la barre : les régénérer avec `--update-snapshots=all` et comparer |
| T19 | `collectibles.spec.ts` (Emotes et Summoner Icons depuis l'accueil, « Esports teams only », rang gardé après filtre, tri et rechargement ; tris par date ; brouillons des six modes d'origine restaurés ; pannes) ; `domain/collectibles.test.ts` ; `scripts/catalog/collectibles.test.ts` | Données figées : `tests/fixtures/collectibles-16.23.json` |
| E8 | `journeys.spec.ts` « E8 » : les 8 modes, desktop et mobile, retour par le nom du site, Dark → Light en cours de classement, rechargement, réouverture de chaque sélecteur | |
| E9 | `mini-catalog.spec.ts` : famille A (5 champions, 12 skins) masquée, B (6) visible, K/DA épinglé, un skin dans B et K/DA compté une fois, mêmes cartes, compteur et brouillon dans les deux ordres | Seuil calculé à la construction : `scripts/catalog/families.test.ts` |
| E11 | `pnpm catalog:check-families` | 107 familles (et non 106) |
| E12 | `selector.spec.ts` « E12 » : Mythic → + Ultimate (union de 180, carte classée reprise, toast « New selection… ») → − Ultimate (retour au brouillon Mythic) | |
| E13 | `selector.spec.ts` « Full + Rarity sort » | |
| E10 | `sync.test.ts` « E10 » (patch avec un skin sans gamme → publié ; gammes en retard → rattaché, même version ; rien → `unchanged` sans aucune requête d'image) ; `pipeline.test.ts` `decide` ; étapes 1 à 3 de `pnpm catalog:rehearsal` (deux déploiements puis zéro sur le staging local) | T14 |

Autres contrôles automatiques de T13 :

| Contrôle | Test | Projets |
|---|---|---|
| axe (WCAG 2.2 A/AA), 23 vues et états, deux thèmes : aucune violation sérieuse ou critique | `a11y.spec.ts` (+ audits ciblés des autres specs) | desktop-1440, mobile-360 |
| Régression visuelle des 23 vues du canvas (1440 ou 360, thème de la maquette ; la 23ᵉ, bandeau de repli des gammes, ajoutée en T14) | `visual.spec.ts`, références `tests/e2e/__screenshots__/` | desktop-1440, mobile-360 |
| Arbre d'accessibilité (ce que lit un lecteur d'écran) : tableau, « Move to… », galerie, accueil | `aria.spec.ts` | desktop-1440 |
| Parcours essentiels sur le moteur de Safari (`@smoke`) | 8 tests marqués `@smoke` | webkit-mobile (iPhone 13) |
| Conformité à la maquette, vue par vue (vraies illustrations) | `pnpm recette:visual`, verdicts dans `reports/recette-visuelle.md` | hors CI (réseau) |

## 2. Recette manuelle

### 2.1 Faite le 28/11/2026 (Claude, Playwright)

- **Accueil :** les 6 modes au clavier (Tab, Entrée : `home.spec.ts`) et au toucher (projet mobile-360, `hasTouch`). Le nom du site ramène à l'accueil sans perte (E8).
- **Les deux thèmes :** menus, dialogues, toasts, états vides et d'erreur audités par axe, contraste compris (`a11y.spec.ts`). Les textes de 11–12 px sont dans le périmètre d'axe : un seul écart trouvé (« Current choice », thème clair), corrigé.
- **Clavier seul :** déplacement Espace + flèches, « Move to… » au clavier, rang hors écran, retour du focus, Échap, Undo/Redo au clavier (`editor.spec.ts`, `persistence.spec.ts`).
- **Rang de 300+ cartes :** mesuré en T12 (`reports/perf.md`, `pnpm perf`).
- **Moteur WebKit :** parcours `@smoke` sur iPhone 13 émulé. Il a révélé un retour de focus qui volait la recherche, corrigé.

### 2.2 À faire sur appareils réels (Tristan, avant T15)

Ces passes ne s'automatisent pas. Elles sont **acceptées par écrit comme reste à faire** (voir le journal) et bloquent T15, pas T14.

| Appareil | Contrôles |
|---|---|
| iPhone, Safari, VoiceOver | Accueil, puis Single Fizz : déplacer une carte par « Move to… » et entendre l'annonce (« … moved to tier S, position 1 of 2 »). Le nom des dialogues est lu (« Move Fizz… », « Choose a skin for Swain »). La galerie a un seul arrêt de balayage avec les flèches, et le choix actuel est annoncé « Current choice ». Le panneau bas reste au-dessus de la barre d'accueil (88dvh, zone sûre). Le glisser tactile fonctionne (appui long de 500 ms), et un défilement sur les cartes ne démarre jamais de glisser. Le thème suit le réglage du système au premier accès |
| Android, Chrome (TalkBack si possible) | Mêmes parcours ; pas de défilement horizontal à 360 px ; cibles ≥ 44 px ; « Move to… » avec 300+ cartes en mode Full |
| Windows, Firefox ou Chrome, NVDA | Navigation par titres (h1 du titre de la tier list, h2 de chaque rang), annonces `aria-live` des déplacements et de l'Undo, état de sauvegarde (« Saved on this device » / « Not saved… »), dialogues nommés et Échap |

## 3. Journal

| Date | Version | Testeur | Résultat | Écarts |
|---|---|---|---|---|
| 2026-11-27 | prototype canvas | Claude (Node) | §0 OK | Visuel et tactile non testés |
| 2026-11-28 | 16.23.1, commit T13 | Claude (Playwright : Chromium 1440 et 360, WebKit iPhone 13) | E1–E9, E11–E13 automatisés et verts ; axe : 0 violation sérieuse ou critique sur 23 vues × 2 thèmes × 2 tailles ; 22 vues du canvas relues contre la maquette (`reports/recette-visuelle.md`) | 7 écarts corrigés (report des rangs à la première ouverture, contraste « Current choice », nom des rangs de « Move to… », focus volé sur WebKit, double bouton d'effacement, ordre des pastilles, séparateurs de milliers). 3 écarts visuels acceptés (design.md). **Reste à faire, accepté par écrit** : §2.2 sur appareils réels (Tristan, avant T15). E10, et la partie synchro de E6 et E7 : T14 |
| 2026-11-29 | 16.23.1, commit T14 | Claude (Vitest, Playwright, `pnpm catalog:rehearsal --e2e` sur `wrangler dev --env staging`) | E10 automatisé (unitaire et répétition : 2 déploiements puis 0) ; partie synchro de E6 (bandeau de la maquette, vue 23 en régression visuelle ; 503 sur contenu inchangé = rien de republié) et de E7 (jeu invalide refusé, staging inchangé) ; retour arrière rejoué, empreinte retirée jamais republiée ; 8 parcours `@smoke` verts contre le staging avec le catalogue réel (`reports/catalog-rehearsal.md`) | Rejoué sur GitHub le 29/11 par Tristan : Catalog #1 (`rehearsal`, vert, 3 min 37 s) et Catalog #2 (`dry_run`, vert, 17 s, inchangé). Production contrôlée après déploiement Workers Builds (`catalog:smoke`, 10/10) |
| 2026-11-29 | Production, commit `6f691a0` | Ami de Tristan, Android (Chrome), partie A | Parcours conformes, sauf un cas : à la première ouverture d'une tier list, la page « remontait » d'elle-même en voulant défiler vers le bas ; **disparu après un rafraîchissement**, non revu ensuite | **Non reproduit** en émulation Pixel 7 (Chrome, vrais événements tactiles) : défilement au doigt (chargement direct et après navigation depuis le sélecteur, après « Move to… »), glisser d'une carte avec défilement automatique, glisser interrompu par le menu système, redimensionnement de la barre d'adresse. Aucune correction faite sans reproduction. À reprendre avec une capture vidéo, le modèle et la version de Chrome si le cas revient |
| 2026-11-29 | Production, avant T18 | Tristan (iPhone), ami (Android) | La page remontait en voulant descendre ; un ami ne voyait pas les skins en touchant un champion | **Cause trouvée et reproduite** : un appui de plus de 200 ms sur une carte démarrait un glisser (le balayage vers le haut faisait remonter la page ; le toucher n'ouvrait pas la galerie). Corrigé en T18 (appui long de 500 ms) ; explique aussi le retour Android précédent. À revérifier sur les deux téléphones |
| 2026-12-01 | Production | Tristan (iPhone, Safari et Chrome) | Best : la galerie de skins s'ouvrait sans grille (titre et « Move … to… » seuls) | Cause : panneau bas sans hauteur explicite, corps `flex: 1` à base 0 réduit à zéro sur iOS. Corrigé (hauteur explicite, corps et grille `flex: 1 1 auto`) ; test E2E de géométrie sur WebKit iPhone 13. Non reproduit par le WebKit de Playwright : **à revérifier sur iPhone** |
| 2026-12-01 | Production, commit `05c612a` | Tristan (ordinateur, souris, vidéo, Single Swain) | Après « The tier list could not open », la page remontait seule jusqu'au rechargement | **Cause reproduite** (Chromium, 18 plantages en 120 séries de glissers) : quand la carte passait d'un rang à l'autre, l'ancrage du défilement du navigateur décalait la page sous le pointeur immobile, et la carte allait et venait jusqu'à l'erreur React 185 ; le minuteur de défilement de dnd-kit survivait ensuite à l'éditeur. **Corrigé** : ancrage coupé pendant un glisser, pas de retour dans un conteneur quitté si le pointeur est immobile (chacun seul : 0 plantage sur 120), minuteur arrêté avec l'éditeur (patch dnd-kit). Deux tests E2E, qui échouent sur l'ancienne version. Les corrections T18 ne concernaient que le tactile. Firefox et Safari non testés pour ce cas ; à confirmer par Tristan |
