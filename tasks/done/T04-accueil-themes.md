# T04 — Accueil à six choix et thèmes Light/Dark sur toutes les vues

**Dépend de :** T01, T02 · **Statut :** Fait (vérifié)

## Objectif
`/` affiche LEAGUE OF SKINS, « Choose a tier list » et six cartes égales (Skin Rarity ajouté le 27/11). Une bascule de thème en un clic, persistante, présente sur toutes les pages.

## Périmètre
Header, ThemeToggle, ModeCard, tokens CSS, mentions légales en pied de page. Pas encore d'éditeur réel (routes vides acceptées).

## Entrées
`design/claude/design.md`, vues Home-Dark, Home-Light et Mobile-Home du canvas, `docs/policy.md` (T02).

## Sorties
`ui/tokens.css`, `Header`, `ThemeToggle`, `ModeCard`, route `/`, métadonnées (title, description, og) en anglais.

## Étapes
1. Variables sémantiques `[data-theme=dark|light]` sur `<html>`.
2. Script inline dans `index.html` : lire le choix stocké, sinon `prefers-color-scheme`, avant le premier rendu (pas de flash).
3. Bascule : changer l'attribut, stocker, conserver focus et défilement.
4. Six cartes illustrées (splash cadré sur le visage, dégradé sombre limité au bas de l'image, nom, phrase courte) : sur desktop, Best Skin per Champion en grande carte à gauche, Full, Skin Lines, Single et Selected en 2 × 2 à droite, Skin Rarity en bandeau dessous ; sur mobile, six cartes horizontales sans bannière. Typographie fantasy réservée au nom LEAGUE OF SKINS. Voir `design/claude/design.md`. Full et Best → `/edit/...`, les quatre autres → `/select/:mode`.

## Scénarios
- Étant donné un système en clair et aucun choix, quand j'ouvre `/`, alors le thème est clair et le bouton s'appelle « Switch to dark mode ».
- Étant donné le thème sombre choisi, quand je recharge une page éditeur, alors il reste sombre sans flash.
- Étant donné le clavier seul, quand je tabule sur l'accueil, alors les six cartes reçoivent le focus et Entrée ouvre chacune.

## Vérification
Playwright E8 (partie thème et accueil) sur desktop et mobile. Contrôle de contraste axe sur `/` dans les deux thèmes.

## Définition de terminé
Les six parcours partent de l'accueil. La bascule est persistante sur mobile et bureau. Aucun texte non anglais dans l'UI.

## Réalisation (27/11/2026)

**Livré :**
- **Routage :** react-router 8 (`src/app/`) : `/`, `/select/:mode` (lines, single, multi, rarity), `/edit/:mode/:scope?`, et une page 404. Les cas sont résolus dans `src/app/modeRoutes.ts` : `/edit/lines` sans périmètre renvoie vers `/select/lines`, et `/select/full` mène à la 404.
- **Thème :**
  - `src/ui/tokens.css` reprend les jetons de design.md.
  - `src/theme/` contient la résolution pure (testée), l'application, la synchronisation entre onglets et avec le système, et le hook.
  - Le script inline d'`index.html` met aussi à jour `theme-color`.
- **Composants :**
  - `Header` : lien d'évitement, fil d'Ariane, bascule.
  - `ThemeToggle` : révélation circulaire par View Transitions, coupée si `prefers-reduced-motion`.
  - `ModeCard` et `Footer`.
  - `FeedbackProvider` : annonces `aria-live` et toasts `role=status`, avec action facultative et pause au survol et au focus. T08 le réutilisera pour Undo.
- **Polices :** auto-hébergées via `@fontsource` (Cinzel 700, Barlow Semi Condensed 600/700, Inter variable). Pas de CDN Google, pour le RGPD et la CSP.
- **Illustrations :** splashs Data Dragon liés en direct, conformément à policy Q1 (Ahri_27, Ezreal_5, Jinx_4, Fizz_0, Seraphine_1, Lux_7). Sur mobile, l'image occupe la droite de la carte pour que le visage reste visible.
- **Pages d'attente :** les sélecteurs et l'éditeur affichent une page « Coming soon » avec le splash du mode et « Back to home ».

**Vérifié :**
- `CI=1 pnpm check` passe : lint, typecheck, Vitest, build et E2E.
- E2E en desktop-1440 et mobile-360 :
  - thème système clair ou sombre ;
  - bascule au clavier et à la souris : focus et défilement conservés, stockage, `theme-color`, toast ;
  - aucun flash au rechargement de `/edit/best`, vérifié au moment où `<body>` apparaît ;
  - valeur stockée invalide, synchronisation entre onglets, bascule de 44 × 44 sur chaque page ;
  - six cartes dans l'ordre, Tab puis Entrée sur chacune ;
  - disposition bento (desktop) et 6 × 128 px sans défilement horizontal (360) ;
  - mentions mot pour mot sur 4 routes ;
  - axe WCAG 2.2 AA dans les deux thèmes sur 4 routes ;
  - métadonnées en anglais ;
  - aucun caractère accentué dans l'UI.

**Décisions (relecture du ticket) :**
1. « Cinq choix » et « cinq cartes » devenaient incohérents depuis l'ajout de Skin Rarity : corrigé en **six**.
2. design.md se contredisait : la ligne ModeCard (« 6 colonnes, 3 sous 1180 px ») et la note « 1440 px : six modes sur une ligne » s'opposaient à la grille 1,25fr/1fr/1fr du ticket. Le ticket fait foi, et design.md est annoté.
3. Le thème est stocké sous sa propre clé `league-of-skins:theme`, sans anticiper le schéma `v1` de T11 (note ajoutée dans T11).
4. Pas d'`og:image` : diffuser des visuels Riot hors du site relève de la question ouverte Q5 de la politique.
5. Le nom accessible d'une carte est son texte visible (titre puis phrase), conformément à WCAG 2.5.3 « label in name », relevé par axe.
6. Ce ne sont pas des boutons mais des liens : les cartes naviguent. Entrée fonctionne nativement, et le clic du milieu ouvre un onglet.
7. « Draft: N ranked » : la prop `draftCount` existe mais reste masquée jusqu'à T11.

**Limite :** les maquettes du canvas (Home-Dark, Home-Light, Mobile-Home) et le prototype ne sont pas dans le dépôt. Le rendu suit design.md et devra être confronté aux maquettes dès qu'elles seront fournies.
