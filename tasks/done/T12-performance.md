# T12 — Optimiser catalogue complet, images et tableau très rempli

**Dépend de :** T08–T11 · **Statut :** Fait (vérifié)

## Objectif
Rester fluide avec tout le catalogue (plusieurs milliers d'entrées) et un rang de plusieurs centaines de cartes.

## Périmètre
Chargement du catalogue, images, rendu de la réserve et des rangs.

## Étapes
1. Une seule requête `catalog.json` (gzip/brotli, `Cache-Control: immutable` sur le chemin versionné) et aucun appel par champion.
2. Images : `loading="lazy"`, `decoding="async"`, tailles fixes, `fetchpriority` bas hors écran, remplacement nommé en cas d'erreur.
3. Réserve : pagination « Show more » par 48 (comme le prototype) ou virtualisation compatible avec dnd-kit.
4. Rangs : `content-visibility: auto` par ligne, mémoïsation des cartes.
5. Mesures : LCP, INP, temps de rendu d'un rang de 500 cartes, sur un mobile milieu de gamme (Chrome throttling 4×) et sur bureau.

## Scénarios
- Étant donné le mode Full avec 500 cartes en S, quand je glisse une carte, alors l'INP reste sous 200 ms.
- Étant donné 3G rapide, alors l'accueil est interactif en moins de 3 s.

## Vérification
`reports/perf.md` : Lighthouse et traces Playwright, desktop et mobile.

## Définition de terminé
Mesures de chargement et de fluidité consignées, objectifs atteints ou écarts justifiés.

---

## Livré (28/11/2026)

| Fichier | Contenu |
|---|---|
| `tests/perf/perf.spec.ts`, `playwright.perf.config.ts` (`pnpm perf`) | Banc de mesure hors de `pnpm check` : accueil en 3G rapide (FCP, LCP, interactif, TBT, octets et requêtes du catalogue) ; Full avec 500 cartes en S (rendu, INP du glisser et de « Move to… », défilement), desktop 1440 et mobile 360 ×4 |
| `scripts/perf/lighthouse.ts` (`pnpm perf:lighthouse`), `lighthouse` 13.6.0 en devDependency | Lighthouse via le Chromium de Playwright (port de débogage, sans chrome-launcher) sur `/`, `/edit/full`, `/select/lines`, mobile et desktop |
| `reports/perf.md`, `reports/perf/*.json` | Méthode, avant / après, Lighthouse, écarts justifiés |
| `scripts/catalog/sync.ts`, `published.ts`, `src/catalog/schema.ts`, `public/catalog-files/`, `public/_headers`, `public/catalog/current.json` | Copie du catalogue à empreinte (`/catalog-files/<16 hex>.json`, `immutable`) désignée par `current.json.path` ; `totals.lines` ; copie courante et précédente gardées |
| `src/data/catalog.ts`, `vite.config.ts`, `src/build-env.d.ts`, `index.html` | Manifeste seul pour l'accueil, la pastille et le pied de page ; embarqué au build comme valeur initiale ; `current.json` préchargé |
| `src/editor/EditorDialogs.tsx`, `Editor.tsx`, `Pool.tsx`, `TierRow.tsx`, `Card.tsx`, `src/domain/search.ts` | Dialogues hors du tableau, props de `DndContext` stables, ids mémoïsés, `resolveCard` en cache, images de la réserve en priorité basse |
| `src/pages/skeletons.tsx`, `src/pages/ModeRoutes.tsx`, `src/selector/selectorCopy.ts`, `src/editor/scopeLabels.ts` | Squelettes de l'éditeur et des sélecteurs à la géométrie exacte, dès la navigation |
| `src/ui/app.css` | `content-visibility: auto` par rang, et par carte au-dessus de 700 px (96 × 173), désactivé pendant un glisser |

## Résultats (médianes, détail dans `reports/perf.md`)

- Full, 500 cartes en S, **INP du glisser** : 152 ms desktop, 24 ms mobile ×4. Objectif < 200 ms atteint.
- **Accueil en 3G rapide, interactif** : 2,1 s desktop, 2,4 s mobile ×4 (5,6 s avant). Objectif < 3 s atteint. Catalogue téléchargé sur l'accueil : 0,9 Ko au lieu de 45,5 Ko.
- « Move to… » : 120 ms desktop (152 avant), 536 ms mobile ×4 (568 avant) : écart justifié dans `reports/perf.md` (mesure `Always` de dnd-kit gardée pour la justesse du glisser).
- Lighthouse : mobile 89 / 100 / 94, desktop 94 / 100 / 100. Accessibilité et bonnes pratiques à 100, CLS à 0 (0,38 avant).

## Remise en question du ticket et décisions

| # | Ticket | Décision | Raison |
|---|---|---|---|
| D1 | « `Cache-Control: immutable` sur le chemin versionné » | Pas sur `/catalog/<version>/` : une **copie à empreinte** sous `/catalog-files/`, `immutable`, désignée par `current.json`. Le chemin versionné reste revalidé | Le catalogue d'une version est enrichi sans changer de version (T05, T06). L'immuabilité sur ce chemin servirait des données périmées. Le préfixe distinct évite que deux règles `_headers` cumulent leurs `Cache-Control` |
| D2 | « Une seule requête `catalog.json` » | Une seule requête de catalogue, **et aucune sur l'accueil** : le manifeste porte `totals.lines`, et il est embarqué au build (valeur initiale) puis relu | L'accueil validait les 2 140 entrées pour afficher trois chiffres : une tâche longue à 5,6 s sur mobile |
| D3 | « `content-visibility: auto` par ligne, mémoïsation des cartes » | En plus : **dialogues isolés** de l'éditeur et props de `DndContext` stables | La mesure a montré que la mémoïsation ne servait à rien tant que le contexte de dnd-kit changeait à chaque rendu de l'éditeur : chaque ouverture de dialogue re-rendait les 500 cartes |
| D4 | — | `content-visibility` par carte au-dessus de 700 px seulement | Sous 700 px, le défilement rapide d'un rang de 500 cartes se dégradait (11 frames > 50 ms au lieu de 3) pour un gain modeste |
| D5 | « `fetchpriority` bas hors écran » | Réserve en priorité basse. Préchargement du splash de l'accueil **essayé puis retiré** | Le préchargement retardait le premier affichage réel en 3G rapide (interactif à 3,1 s au lieu de 2,4 s), au-delà de l'objectif |
| D6 | « Pagination ou virtualisation » | Pagination par 48 gardée (déjà là, comme le prototype). Pas de virtualisation | Les objectifs sont atteints sans elle, et elle romprait le glisser-déposer clavier de dnd-kit (T08) |
| D7 | « Mobile milieu de gamme » | Émulation : processeur ×4 (comme Lighthouse), 360 × 800. Pas d'appareil réel | Aucun appareil disponible ici ; la mesure sur appareil réel est notée pour T13 |
| D8 | — | Squelettes à la géométrie exacte, fallback des routes | Lighthouse : CLS de 0,38 (le pied de page remontait puis redescendait) |
| D9 | — | `MeasuringStrategy.Always` de dnd-kit gardé ; `WhileDragging` essayé puis retiré | `WhileDragging` évitait la mesure de 500 cartes au clic (« Move to… » mobile 536 → 408 ms), mais un glisser d'un rang vers la réserve la manquait une fois sur trois. La justesse passe avant |
| D10 | — | `content-visibility` des cartes désactivé pendant un glisser | Sinon, au défilement automatique, les rectangles changeaient, la cible oscillait et dnd-kit bouclait (erreur React 185) |

## Pour les tickets suivants

- **T13** : mesurer « Move to… » et le démarrage du glisser sur un vrai mobile avec un rang de 300 cartes et plus (recette §2). Le banc `pnpm perf` sert de référence.
- **T14** : `pnpm catalog:sync` écrit la copie à empreinte et nettoie `public/catalog-files/` (copie courante et `previous` gardées). Le retour arrière doit republier la copie de `previous` si elle a été supprimée.
- **T15** : la réponse à `docs/policy.md` Q1 (copies redimensionnées, AVIF) débloquerait le LCP de l'accueil mobile et le poids des splashs de la galerie.
