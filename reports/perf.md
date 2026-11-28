# Performance (T12) — 28/11/2026

Mesures sur le build de production (`vite preview`), Chromium de Playwright, machine de développement (WSL2).
Données brutes : `reports/perf/*.json`.

## Méthode

| Outil | Commande | Ce qu'il mesure |
|---|---|---|
| Banc Playwright | `pnpm perf` (`playwright.perf.config.ts`, `tests/perf/perf.spec.ts`), `PERF_LABEL=<nom>` | Accueil en **3G rapide** (préréglage DevTools : 562,5 ms, 1,44 Mb/s) : FCP, LCP, « interactif » (fin de la dernière tâche longue, fenêtre de calme de 5 s), TBT, octets et requêtes du catalogue. Éditeur **Full avec 500 cartes en S** (brouillon injecté) : temps jusqu'aux 500 cartes rendues, INP du glisser d'une carte dans S, INP de « Move to… » (ouvrir, choisir A, « Move here »), défilement de toute la page (frames de plus de 50 ms). INP = plus longue interaction de la fenêtre (Event Timing, seuil 16 ms) ; frames = Long Animation Frames |
| Lighthouse 13.6.0 | `pnpm perf:lighthouse <nom>` (preview lancé à part) | Scores et métriques sur `/`, `/edit/full`, `/select/lines`, en mobile (réglages par défaut : 4G lente simulée, CPU ×4) et desktop |

- **Desktop** : 1440 × 900, sans bridage du processeur. **Mobile** : 360 × 800, écran 2×, tactile, **processeur ralenti 4×** (mobile milieu de gamme, comme Lighthouse).
- Chaque valeur « après » est la **médiane de 3 passages** (`final1` à `final3`) sur une machine au repos (charge < 1,6). « Avant » est un passage unique, sur le code de `main` avant T12 (`avant-*.json`). Une série prise sous charge (charge 3,1) avait doublé certains temps mobiles : elle a été écartée et refaite.
- Les illustrations viennent du CDN Data Dragon, dont la latence varie : le LCP Lighthouse de l'accueil mobile va de 3,5 à 8,8 s sur trois passages du même code.

## Résultats

### Banc Playwright

| Mesure | Desktop avant | Desktop après | Mobile avant | Mobile après | Objectif |
|---|---:|---:|---:|---:|---|
| Accueil, 3G rapide : FCP / LCP | 2 056 ms | 2 064 ms | 2 440 ms | 2 384 ms | — |
| Accueil, 3G rapide : **interactif** | 2 056 ms | 2 064 ms | **5 586 ms** | **2 384 ms** | **< 3 s** ✓ |
| Accueil : TBT | 0 ms | 0 ms | 5 ms | 0 ms | — |
| Accueil : catalogue téléchargé | 45,5 Ko (2 requêtes) | **0,9 Ko** (`current.json`) | 45,5 Ko | **0,9 Ko** | — |
| Full, 500 cartes en S : rendu | 413 ms | 457 ms | 1 360 ms | 1 680 ms | — |
| Full, 500 en S : **INP du glisser** | 176 ms | **152 ms** | 24 ms | **24 ms** | **< 200 ms** ✓ |
| Full, 500 en S : pire frame du glisser | 221 ms | 248 ms | 909 ms | 847 ms | — |
| Full, 500 en S : **INP de « Move to… »** | 152 ms | **120 ms** | 568 ms | **536 ms** | < 200 ms : écart mobile (voir plus bas) |
| Full, 500 en S : frames > 50 ms au défilement | 0 | 0 | 5 | 10 | — |

### Lighthouse (médiane de 3 passages)

| Page | Mobile perf. | Mobile LCP | Mobile TBT | Mobile CLS | Desktop perf. | Desktop LCP | Desktop CLS |
|---|---:|---:|---:|---:|---:|---:|---:|
| `/` | 89 | 3,8 s | 30 ms | 0 | 94 | 1,6 s | 0,003 |
| `/edit/full` | 100 | 0,8 s | 40 ms | **0** (0,38 avant correction) | 100 | 0,2 s | **0** (0,14 avant) |
| `/select/lines` | 94 | 3,0 s | 70 ms | **0** (0,37 avant) | 100 | 0,2 s | 0 |

Accessibilité et bonnes pratiques : **100** sur les six pages.

## Ce qui a été fait

| # | Changement | Effet mesuré |
|---|---|---|
| 1 | **Catalogue à empreinte** : `pnpm catalog:sync` écrit aussi `public/catalog-files/<16 hex>.json`, servi `immutable` ; `current.json.path` le désigne. Le chemin versionné reste revalidé (il peut être enrichi sans changer de version, T05) | Les visites suivantes ne revalident que `current.json`. Une seule requête de catalogue, aucun appel par champion |
| 2 | **Manifeste enrichi** (`totals.lines`) et **embarqué au build** (`vite.config.ts`) ; `current.json` préchargé par `index.html`. L'accueil, la pastille du patch et le pied de page ne lisent que le manifeste | Accueil mobile interactif à 2,4 s au lieu de 5,6 s : la validation des 2 140 entrées (tâche longue tardive) n'a plus lieu sur l'accueil |
| 3 | **Dialogues isolés** (`EditorDialogs`) : ouvrir « Move to… », la galerie, le menu de rang ou Reset ne re-rend plus l'éditeur. Chaque rendu de l'éditeur re-rendait les 500 cartes par le contexte de dnd-kit | INP de « Move to… » desktop 152 → 120 ms |
| 4 | **Props de `DndContext` stables** (`measuring`, `autoScroll`, `accessibility` ; annonces lisant le brouillon par référence), tableaux d'ids des `SortableContext` mémoïsés, `resolveCard` mis en cache (même vue pour la même carte) | Moins de rendus pendant un glisser ; INP du glisser desktop 176 → 152 ms |
| 5 | **`content-visibility: auto`** sur chaque rang, et sur chaque carte au-dessus de 700 px (taille réservée = taille réelle mesurée, 96 × 173), désactivé pendant un glisser | Moins de travail de style et de peinture hors écran (desktop) |
| 6 | **Squelettes** de l'éditeur et des sélecteurs à la géométrie exacte, affichés dès la navigation (fallback des routes) | CLS 0,38 → 0 sur mobile, 0,14 → 0 sur desktop |
| 7 | Images de la réserve en `fetchpriority="low"` ; `loading="lazy"`, `decoding="async"`, tailles fixes et remplacement nommé déjà en place (T08) | — |
| 8 | Réserve paginée par 48 (« Show more », déjà en place, comme le prototype) : pas de virtualisation | — |

## Écarts et choix

- **« Move to… » sur mobile (536 ms au lieu de < 200 ms, 568 avant)** : la mesure `MeasuringStrategy.Always` de dnd-kit relève toutes les cartes dès le `pointerdown` d'un simple clic, puis met à jour son contexte : les 500 cartes se re-rendent. S'y ajoutent le coût natif de `showModal` (page rendue inerte, recalcul du style d'environ 4 400 éléments) et l'`IntersectionObserver` des 500 images différées, processeur ralenti 4 fois. `WhileDragging` évitait la mesure au clic (408 ms), mais **un glisser d'un rang vers la réserve la manquait une fois sur trois** (réserve mesurée trop tôt) ; avec une re-mesure toutes les 150 ms, encore une fois sur quatre. La justesse du glisser passe avant : `Always` est gardé (choix de T08). Le scénario du ticket (le glisser) est sous l'objectif : 24 ms sur mobile, 152 ms sur desktop. À vérifier sur un vrai mobile en T13.
- **`content-visibility` par carte et glisser** : pendant un glisser, les cartes sont toutes rendues (`[data-dragging]`). Sans cela, au défilement automatique, les cartes qui passaient de « sautée » à « rendue » changeaient de rectangle, la cible oscillait et dnd-kit bouclait (erreur React 185, test « auto-scroll » rouge une fois sur deux).
- **`content-visibility` par carte sous 700 px : non retenu.** Il réduisait « Move to… » d'environ 90 ms mais dégradait le défilement rapide d'un rang de 500 cartes (11 frames de plus de 50 ms au lieu de 3). La fluidité du défilement (recette §2) passe avant.
- **Préchargement du splash de l'accueil : retiré.** Il améliorait le LCP Lighthouse (4,6 → 3,8 s), mais retardait le premier affichage réel en 3G rapide (interactif à 3,1 s au lieu de 2,4 s, au-delà de l'objectif) : les 160 Ko du splash concurrençaient le JavaScript.
- **LCP Lighthouse de l'accueil mobile (3,5 à 8,8 s)** : l'élément LCP est le splash Data Dragon (1215 × 717, 160 Ko) affiché dans une carte de 128 px. `docs/policy.md` Q1 impose des liens directs, sans copie redimensionnée ni WebP, tant que Riot n'a pas répondu (T15). Même limite pour la galerie de skins (splashs entiers, chargés en différé dans le dialogue). À reprendre si Q1 l'autorise : variantes 400 px en AVIF.
- **Rendu initial de 500 cartes (458 ms desktop, 1,6 s mobile ×4)** : légèrement au-dessus du passage « avant », dans le bruit de la machine. Pas de virtualisation des rangs : elle romprait le glisser-déposer et la navigation clavier de dnd-kit (T08) pour un gain réservé à des rangs de plusieurs centaines de cartes.
- **Démarrage du glisser sur mobile (pire frame ~850 ms, ×4)** : dnd-kit mesure toutes les cartes au démarrage. Une seule frame, après l'appui de 200 ms. À revoir si des joueurs classent des rangs de plusieurs centaines de cartes au doigt.
