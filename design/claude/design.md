# Design — LEAGUE OF SKINS

Source : canvas Design « LEAGUE OF SKINS » (24 vues), exporté dans `design/claude/LEAGUE OF SKINS.html` (vues et prototype complet). Ce fichier est la refonte : son rendu fait foi, et le prototype qu'il contient fait foi pour les comportements. Ce document en résume l'intention ; en cas d'écart, le fichier HTML l'emporte (voir « Mise en œuvre » en fin de document).

## Identité (refonte du 27/11/2026)

- **Typographie :** Cinzel 700, en or, **uniquement** pour le nom LEAGUE OF SKINS. Titres de modes, noms de skins, lettres de rang et filtres en **Barlow Semi Condensed** 600/700. Texte courant en **Inter**.
- **Couleurs :** palette inspirée du client LoL (bleu nuit, or, cyan). L'or est réservé à la signature (logo). Le cyan sert à la sélection, au focus, à l'emplacement de dépôt et au bouton principal.
- **Surfaces :** sobres, filets de 1 px, rayons de 8 à 14 px, plus d'espace entre les sections. Pas de cadre doré, pas de néon permanent, pas de verre dépoli.
- **Illustrations :** le contenu principal.
  - Accueil : splash en `object-fit: cover`, cadré sur le visage, avec un dégradé sombre limité au bas de l'image (à gauche sur les cartes larges et sur mobile). Le texte reste ivoire #F5EFE3 dans les deux thèmes, pour rester lisible sur le splash.
  - Rangs et réserve : loading screen recadré en haut (`object-position: 50% 12%`).
  - Galerie : splash entier (ratio 1215/717).
- **Mouvements (150 à 420 ms) :** survol (léger soulèvement, contour cyan, zoom de 3–5 % sur l'image), sélection (anneau cyan), dépôt (rebond et halo cyan sur la carte), apparition des dialogues et du toast. Tout est coupé si `prefers-reduced-motion`.

## Tokens sémantiques

| Token | Sombre (bleu nuit / ivoire) | Clair (blanc cassé / bleu encre) | Usage |
|---|---|---|---|
| `--bg` | #0A1428 | #F7F5F0 | fond de page |
| `--surface` / `--surface2` | #0F1C30 / #14243B | #FFFFFF / #F1EEE7 | panneaux, barre d'outils, survols |
| `--well` | #0C182A | #F4F1EA | fond calme derrière les cartes d'un rang |
| `--line` / `--line2` | #1D2E46 / #2B4061 | #E4DFD5 / #CFC7B8 | filets / bordures de contrôles |
| `--text` / `--muted` | #F0E6D2 / #A6B3C4 | #0E1E33 / #4B5868 | texte (≥ 4,5:1) |
| `--gold` | #C8AA6E | #8A6A2B | logo uniquement |
| `--cyan` | #0AC8B9 | #007C80 | sélection, focus, emplacement de dépôt, bouton principal |
| `--danger` | #F29A8A | #A3361F | erreurs |

- **Étiquettes de rang :** couleur pleine sur l'étiquette seulement, lettre de 40 px en encre #0A1428 : S #E9A07A, A #E6C36A, B #B6D58F, C #86C8DA, D #B4ACE3 (8 couleurs au choix ; arbitrage T08 pour les 3 autres : rose #E6A3C8, menthe #8ED6B8, pierre #C9C1B1, contraste de l'encre ≥ 4,5:1).
- **Icônes de rareté :** ce sont les icônes du client (`assets/rarity/`), découpées dans la capture fournie par Tristan avec un fond transparent. Arbitrage T08 : les captures étaient mal nommées (décalées d'un rang), elles sont remplacées par les fichiers officiels CommunityDragon 16.23 (`src/assets/rarity/`, 48 px de haut) ; masque des bases dessiné en SVG. Elles apparaissent en bas à gauche de chaque carte (20 px sur desktop, 15 px sur mobile, ombre portée pour rester lisibles sur le splash), dans la galerie, l'aperçu, les en-têtes de groupe du tri Rarity et le sélecteur Skin Rarity.
  - Correspondance : Transcendent `gem-transcendent`, Exalted `gem-exalted`, Ultimate `gem-ultimate`, Mythic `gem-mythic`, Legendary `gem-legendary`, Epic `gem-epic`. Les skins de base ont le masque `base-mask`.
  - Rare et Standard n'ont pas d'icône dans le client : ils ne gardent que le libellé texte.
  - En production, préférer les fichiers officiels de CommunityDragon (`rarityGemPath` des fiches ou icônes du plugin `rcp-fe-lol-static-assets`) en meilleure résolution. Les captures (environ 25 px) ne sont qu'un relais pour le prototype. Vérifier l'usage de ces visuels lors de T02.

## Mises en page clés

- **Accueil desktop :** grille 1,25fr / 1fr / 1fr. Best Skin per Champion en grande carte sur deux rangées à gauche, Full / Skin Lines / Single / Selected en 2 × 2 à droite, Skin Rarity en bandeau sur toute la largeur. Sous 1100 px : deux colonnes, la grande carte en haut.
- **Accueil mobile :** pas de bannière, six cartes horizontales de 128 px (splash plein cadre, dégradé à gauche, nom et phrase courte).
- **Éditeur :** rangs empilés et séparés, étiquette colorée de 76 px, cartes de 96 × 120 (66 × 84 sur mobile) avec nom sur deux lignes et rareté. Au glisser, un emplacement fantôme pointillé cyan, de la taille d'une carte, s'insère exactement à la position de dépôt. Sous le tableau, une barre compacte et collante réunit Unranked (compteur), recherche, tri, filtre de rareté, « Group by champion » et le nombre de résultats.
- **Galerie de skins :** dialogue de 1120 px. À gauche, un grand aperçu du skin survolé ou ciblé (nom, rareté, gammes, « Current choice »). À droite, une grille de cartes splash entièrement cliquables ; le choix actuel a un contour cyan et une coche. Sur mobile : panneau bas, grille à deux colonnes, sans aperçu.

## Composants et états

| Composant | États | Notes |
|---|---|---|
| Header | accueil / sélecteur / éditeur | Nom = bouton retour accueil sans effacer le brouillon. Fil « mode », pastille de source du catalogue (« Imported catalog » dans le prototype, numéro de patch en production), état de sauvegarde (`role=status`), bascule de thème 44×44 |
| ThemeToggle | dark (icône soleil) / light (icône lune) | `aria-label` = action : « Switch to light mode » / « Switch to dark mode » |
| ModeCard ×6 | repos, survol, focus, « Draft: N ranked » | Mise en page : voir « Accueil desktop / mobile » ci-dessus (arbitrage T04 : l'ancienne grille « 6 colonnes, 3 sous 1180 px, 1 sous 700 px » contredisait la grille 1,25fr/1fr/1fr et le ticket, elle est abandonnée). Pictogramme rareté : gemme taillée |
| Selector | vide, sélection, recherche sans résultat, source de gammes indisponible | Liste à cases ou radios (44 px), pastilles amovibles, compteur combiné, aperçu 16 vignettes, CTA « Create tier list » ou « Open tier list » |
| TierBoard / TierRow | vide (« Drop cards here or use Move to… »), cible de dépôt | Libellé 80 px (46 px mobile), bouton ⋮ 48 px par rang |
| Card | repos, survol (poignée ↔), glissée (35 %), insertion avant/après (barre 3 px `--cool`), image absente, entrée indisponible, badge de gamme | 96×120 desktop, 64×80 mobile. Nom sur 2 lignes toujours visible, sous-titre « Base skin » ou skin choisi. Arbitrage T08 : **66 × 84** sur mobile (ticket), et l'emplacement fantôme pointillé cyan remplace la barre d'insertion |
| Pool « Unranked » | normal, groupé par champion, trié par rareté (groupes de Transcendent à Standard, puis Base skins), chargement (squelettes), « All ranked », « No matching results », « Show more » | Recherche + effacement, tri segmenté, compteur filtré |
| SkinPicker | ancré sous la carte (≥ 700 px), centré (sans ancre), panneau bas (< 700 px) | Base en premier, repère « Current choice », bouton « Move <champ> to… » |
| MoveDialog | tier choisi, position (première, −, +, dernière), « Back to Unranked » | Dialogue nommé, Échap, retour du focus sur la carte, annonce `aria-live` |
| TierMenu | renommer, 8 couleurs, monter, descendre, supprimer (+ confirmation avec nombre de cartes) | Toast avec Undo après suppression |
| Toast | info, avec Undo | `role=status`, 8 s |

## Responsive

- Points de rupture **par conteneur** (`container-type: inline-size` sur la coquille) : 1180, 860, 700 px.
- 360 px : pas de défilement horizontal. Trois cartes de 64 px par ligne de rang, outils sur toute la largeur, tri segmenté plein écran, cibles ≥ 44 px (la poignée de carte est masquée, le tap ouvre l'action).
- 1440 px : accueil en grille 1,25fr/1fr/1fr (arbitrage T04, et non « six modes sur une ligne »), environ 12 cartes par ligne de rang.

## Accessibilité

- Uniquement de vrais `button`, `input` et `label`. Focus visible de 2 px. Dialogues `role=dialog` avec `aria-modal`, `aria-labelledby`, Échap et retour du focus.
- Chaque carte annonce « nom, skin, rang et position, action ».
- Une région `aria-live` annonce les déplacements, les changements de skin, l'annulation et le thème.
- `prefers-reduced-motion` coupe les animations.

## À reprendre en React

- Remplacer les emplacements nommés par `<img>` Data Dragon : portrait `loading/{alias}_{num}.jpg` dans les cartes, `splash` recadré en `object-position: 50% 20%` dans le sélecteur. Garder la boîte à ratio fixe pour éviter les sauts.
- Pièges dans les rangs : focus géré par dnd-kit. Garder l'id stable de la carte pour le retour du focus.

## Mise en œuvre de la refonte (28/11/2026)

Le CSS de la maquette est repris tel quel dans `src/ui/los.css` (classes `.los-*`). Seule la portée change : les jetons vivent sur `:root` et `[data-theme='light']`, pour couvrir aussi les dialogues et le toast. Les ajouts de l'application sont dans `src/ui/app.css` : `<dialog>` natif habillé en `.los-pop`, glisser-déposer, transitions de vue et mouvement réduit.

| Point | Maquette | Application | Raison |
|---|---|---|---|
| Nom LEAGUE OF SKINS et titre de la tier list | La règle `.los-brand` déclare Cinzel, mais `.los button, .los input { font-family: inherit }` l'écrase : le rendu est en Inter 700 | Inter 700, comme le rendu | Le rendu de la maquette fait foi. Pour revenir à Cinzel, il suffit de retirer `.los-brand` de la règle Inter d'`app.css` et de réimporter la police |
| Patch dans la barre | « Imported catalog », dans une pastille cerclée | « Patch 16.23 » sans cercle (demande du 01/12, T20 ; règle dans `app.css`), avec une infobulle sur les sources | design.md : numéro de patch en production |
| Gemmes de rareté | Images non embarquées (icônes cassées) | Gemmes officielles CommunityDragon (`src/assets/rarity/`) et masque des bases | Intention de la maquette |
| Bandeau Skin Rarity de l'accueil | L'étiquette « Risen Legend Ahri » chevauche le titre | Le texte descend de 40 px | Défaut visible de la maquette |
| Pied de page | Une mention Riot et une ligne de sources | Ligne du catalogue, puis les trois mentions exactes de `docs/policy.md` | Politique Riot (T02), vérifiée mot pour mot par les tests E2E |
| Bouton « Move to… » des cartes | Bouton focalisable | Même bouton au survol, mais hors tabulation et masqué aux lecteurs d'écran | Entrée sur la carte ouvre déjà « Move to… » ; on évite 2 140 arrêts de tabulation en double |
| Badge de gamme (Skin Lines) | Dans l'illustration | Même place à l'écran, mais en tête du texte et du nom accessible | WCAG 2.5.3 : le texte visible suit l'ordre du nom, y compris sous 700 px où le sous-titre est masqué |
| Titre de page | Le titre est seulement un champ modifiable | Champ modifiable, plus un `<h1>` masqué portant le titre | Navigation par titres au lecteur d'écran |
| Single Champion | « Change champion » | « Change champion » et « Add champions » | T09 C4 : passer à la comparaison depuis un champion seul |
| Cases à cocher | Natives, claires dans les deux thèmes (pas de `color-scheme`) | Identiques (`color-scheme: light` sur ces cases) | Rendu de la maquette |
| Undo | Bouton, sans Redo | Bouton Undo ; Redo au clavier seulement (Ctrl+Shift+Z, Ctrl+Y) | Fonction gardée sans changer l'écran |
| Galerie de skins sous 700 px (T13) | La vue « Mobile — skin picker sheet » garde l'aperçu et serre la grille (noms coupés mot par mot) | Panneau bas, deux colonnes, sans aperçu | Intention écrite plus haut (« Sur mobile : panneau bas, grille à deux colonnes, sans aperçu ») et T10 ; le rendu de la maquette y est cassé |
| Étiquette « Current choice », thème clair (T13) | Cyan #007C80 sur `--cyan-soft` : 4,37:1 | #006B6F pour ce seul texte : 5,5:1 | Contraste AA (axe) ; teinte inchangée |
| État de chargement de l'éditeur (T13) | « 0 / 173 ranked » | « Loading the skin catalog… » | Le total n'est connu qu'avec le catalogue ; afficher 0 serait faux |
| Bandeau « Skin line source unavailable » (T14) | Vue 23, sous la note du sélecteur Skin Lines | Identique, affiché quand le catalogue publié porte `familiesCoverage.namesVerified: false` ; date = `mapValidatedAt`. Entrée en fondu de 280 ms (coupée en mouvement réduit), état final identique | Le site ne lit aucune source de gammes en direct : la panne est constatée à la synchro et portée par le manifeste |
| Page About (T15) | Absente de la maquette | `/about` : composants de la maquette (`.los-page`, `.los-back`, `.los-h2`, `.los-lede`, `.los-panel`, `.los-h3`) en grille 2 × 2 (une colonne sous 860 px) : « Free, with no account », « Data and artwork », « Legal » (les deux mentions à l'identique), « Contact » (X, GitHub, TikTok `ibluestarz`, boutons secondaires de 44 px, pas d'e-mail). Fil « About » dans la barre. Entrée des panneaux en fondu décalé, coupée en mouvement réduit | Exigée par T15 (étape 1) et `docs/policy.md` §3.2 |
| Lien « About League of Skins » (T15) | Pied de page sans lien | Dernière ligne du pied de page, soulignée, cyan au survol | Seul accès à `/about` ; même précédent que les mentions légales du pied de page. Hors des zones capturées par les références visuelles |
| Bouton « Export » de l'éditeur (T16) | Absent de la maquette (demande du porteur du projet, 29/11) | Bouton secondaire de la barre d'outils, entre « Add tier » et « Reset », icône de téléchargement ; sous 700 px, icône seule de 44 × 44 (texte gardé pour les lecteurs d'écran) pour que la barre de la maquette tienne sur une ligne. `aria-disabled` tant qu'aucune carte n'est classée : un clic explique (toast) | Fonction demandée ; références visuelles des vues de l'éditeur régénérées |
| Dialogue « Export tier list » (T16) | Absent | `.los-pop` élargi à 760 px au-dessus de 700 px seulement ; sous 700 px, panneau bas pleine largeur, aperçu réduit, actions en grille 2 × 2, page derrière bloquée (recette iPhone du 29/11) : aperçu entier de l'image (barre de progression des illustrations, fondu à l'arrivée), « Download PNG » (principal), « Download PDF », « Copy image », « Share… » si le navigateur sait partager un fichier (iPhone : enregistrer dans Photos). Toasts de confirmation | Composants de la maquette |
| Image exportée (T16) | Absente | Thème courant ; titre = nom du mode en capitales (Barlow 700), sous-titre = éléments du périmètre ; rangs aux couleurs du brouillon, étiquette pleine hauteur ; portraits recadrés en haut comme les cartes ; pied : adresse du site en cyan (pas de mention Riot, décision du 29/11, `docs/policy.md` Q5). Largeur ajustée au rang le plus rempli (6 à 10 cartes par ligne), réserve exclue | Demande du porteur du projet ; `docs/policy.md` Q5 |
| Cartes non sélectionnables (T15, iPhone) | — | `user-select: none` et `-webkit-touch-callout: none` sur les cartes : sur iOS, l'appui long sélectionnait le texte et annulait le glisser | Constaté sur appareil réel ; rendu inchangé |
| Icônes d'application (installation) | Favicon SVG seul | Icônes PNG générées depuis `design/logo.png` (T20 ; fond transparent, bleu nuit pour « maskable » et iPhone) : 192, 512, 512 « maskable » (dessin dans la zone sûre), 180 pour iPhone ; manifeste en `standalone`, couleurs `#0A1428` | Android ne proposait pas d'installer le site (retour du 29/11) |
| Logo de la barre et de l'onglet (T20) | Losange doré | Masque doré et turquoise dessiné par le porteur du projet (`design/logo.png`, voile transparent du fichier d'origine retiré, dessin inchangé), sans fond, dans les deux thèmes : 36 px dans la barre (`src/assets/logo.png`), 96 px pour l'onglet (`public/favicon.png`) | Demande du 01/12 |
| Filtre « Gender » de la réserve (T17) | Absent de la maquette (demande du 29/11) | Interrupteur à trois positions dans la barre de la réserve, au gabarit des champs voisins, **en icônes** (♀, mixte, ♂ ; nom en texte pour les lecteurs d'écran et en infobulle) : Female (pastille rose #E6A3C8), Both (neutre), Male (bleu #86C8DA), encre sombre sur les pastilles ; vrais boutons radio (flèches au clavier), glissement de 220 ms. Sous 700 px, pleine largeur, cibles de 44 px. La recherche peut descendre à 200 px pour que la barre tienne sur une ligne à 1440 px | Tier lists « waifu / husbando » ; références visuelles des vues de l'éditeur régénérées |
| « Select all » des Skin Lines (T17) | Absent | Bouton texte cyan sur la ligne « FIND A SKIN LINE », aligné à droite : « Select all », « Select all N shown » pendant une recherche, puis « Clear all » / « Clear shown » ; toast de confirmation | Demande du 29/11 ; vues 7 et 23 régénérées |
| Titre de l'image exportée (T17) | — | Titre modifié par le joueur en grand, tel quel (deux lignes au plus) ; le mode passe en tête du sous-titre. Titre non modifié : mode en capitales, comme avant | Demande du 29/11 |
| Listes « Sort » et « Rarity » (T17) | `<select>` natif : la liste système s'ouvrait en blanc sur le thème sombre (« rectangles qui cassent la DA », retour du 29/11) | Composant `Select` (`src/components/Select.tsx`, motif ARIA combobox) : fermé, le champ de la maquette à la même largeur (celle de l'option la plus longue, comme le natif) ; ouvert, panneau aux couleurs du thème (surface, filet `--line2`, ombre des dialogues), gemmes de rareté, option survolée en `--surface2`, coche cyan, ouverture vers le haut s'il manque de place, entrée de 160 ms. Anneau de focus au clavier seulement | Demande du porteur du projet |
| Année d'une réédition (T18) | Le nom complet « Prestige K/DA Kai'Sa (2022) », souvent coupé sur deux lignes | Pastille « 2022 » en bas à droite de l'illustration (pendant de la gemme de rareté), fond bleu nuit translucide, Barlow 700 ; nom visible sans l'année. Cartes, galerie, grand aperçu, image exportée | Demande du 29/11 |
| Glisser tactile (T18) | — | Appui long de 500 ms (au lieu de 200) avant de soulever une carte au doigt ; vibration courte sur Android | Un défilement devenait un glisser et la page remontait |
| « Reset skins » de la réserve (T18) | Absent de la maquette (demande du 29/11) | Mode Best seulement : bouton au gabarit des champs de la barre, à côté de « Gender » (icône de retour, contour rouge au survol) ; grisé sans skin choisi (un clic l'explique). Confirmation `alertdialog` au gabarit de « Reset » (« Reset every skin to base? », nombre de champions concernés), puis toast avec Undo. Sous 700 px, pleine largeur, 44 px | Éviter les erreurs : action groupée, confirmée, annulable |

| Cartes « Emotes » et « Summoner Icons » de l'accueil (T19) | Absentes | Nouvelle rangée sous le bandeau Skin Rarity, alignée sur les colonnes de la maquette (les six cartes ne bougent pas) ; deux colonnes sous 1100 px, cartes de 128 px sous 700 px. Vignettes réelles sur fond bleu nuit, dans les deux thèmes | Demande du 01/12 |
| Cartes d'emote et d'icône (T19) | Portrait recadré | Illustration carrée, montrée entière (éditeur et image exportée) | Un recadrage couperait l'objet |
| Barre de la réserve en Emotes et Summoner Icons (T19) | — | Case « Esports teams only » à la place de « Gender » ; tri et filtre « Rarity » masqués pour les emotes ; tris « Date added: newest first / oldest first » depuis T20 (ajout au jeu, pas sortie) | Seulement ce que les sources permettent (`docs/catalogue.md` §10) |
| Tris « Release date: newest first / oldest first » (T19) | Absents | Modes de skins. Ces libellés longs n'élargissent le champ « Sort » que lorsqu'ils sont choisis. Infobulle de carte : « Patch 26.23 », ou « Released 15 Nov 2011 » pour une base | Garde la largeur de la maquette |
| Repli d'une illustration absente (T19) | Texte dans la carte | Même rendu, texte dessiné en CSS | WCAG 2.5.3 : il n'est pas dans le nom accessible |
| Cadrage des illustrations de l'accueil (T21) | Un point focal fixe par image (`object-position`) | Le visage de chaque illustration est mesuré dans l'image (`subject`, `src/home/modes.ts`) ; à chaque taille de carte, `frameImage` (`src/home/framing.ts`) le place hors du texte (à droite sur les cartes basses : téléphone, bandeau ; dans le tiers haut ailleurs), avec un zoom d'au plus 1,8×. Hors téléphone, la grande carte et le bandeau ne sont pas zoomés (`large`, `modes.ts`) ; le bandeau descend l'image pour montrer la tête entière. Le point focal de la maquette ne sert qu'avant la première mesure | Retour du 04/12 : têtes coupées ou cachées par le texte, surtout sur téléphone et dans le bandeau Skin Rarity. Retour du 05/12 : Swain trop zoomé sur ordinateur, Ahri du bandeau trop haute |
| Mode Items (T22) | Absent | 9ᵉ carte de l'accueil, « Items », avec quatre icônes d'objets, dans la rangée des Emotes et des Summoner Icons : trois colonnes de la maquette sur ordinateur ; à deux colonnes (≤ 1 100 px), Items prend la rangée entière ; empilée sur téléphone. Éditeur : cartes carrées comme les icônes (icône Data Dragon de 64 px), sous-titre des modes actuels (« SR · ARAM · Arena ») ou « Removed after patch 13.24 » ; listes « Mode » (modes actuels, puis anciens modes « (retired) ») et « Period » (All, This patch, Deleted) à la place de « Esports teams only » | Demande du 04/12 ; même composants que les listes « Sort » et « Rarity » |
