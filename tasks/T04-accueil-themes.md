# T04 — Accueil à cinq choix et thèmes Light/Dark sur toutes les vues

**Dépend de :** T01, T02 · **Statut :** À faire

## Objectif
`/` affiche LEAGUE OF SKINS, « Choose a tier list » et six cartes égales (Skin Rarity ajouté le 27/11). Une bascule de thème en un clic, persistante, présente sur toutes les pages.

## Périmètre
Header, ThemeToggle, ModeCard, tokens CSS, mentions légales en pied de page. Pas encore d'éditeur réel (routes vides acceptées).

## Entrées
`docs/design.md`, vues Home-Dark, Home-Light et Mobile-Home du canvas, `docs/policy.md` (T02).

## Sorties
`ui/tokens.css`, `Header`, `ThemeToggle`, `ModeCard`, route `/`, métadonnées (title, description, og) en anglais.

## Étapes
1. Variables sémantiques `[data-theme=dark|light]` sur `<html>`.
2. Script inline dans `index.html` : lire le choix stocké, sinon `prefers-color-scheme`, avant le premier rendu (pas de flash).
3. Bascule : changer l'attribut, stocker, conserver focus et défilement.
4. Six cartes illustrées (splash cadré sur le visage, dégradé sombre limité au bas de l'image, nom, phrase courte) : sur desktop, Best Skin per Champion en grande carte à gauche, Full, Skin Lines, Single et Selected en 2 × 2 à droite, Skin Rarity en bandeau dessous ; sur mobile, six cartes horizontales sans bannière. Typographie fantasy réservée au nom LEAGUE OF SKINS. Voir `docs/design.md`. Full et Best → `/edit/...`, les quatre autres → `/select/:mode`.

## Scénarios
- Étant donné un système en clair et aucun choix, quand j'ouvre `/`, alors le thème est clair et le bouton s'appelle « Switch to dark mode ».
- Étant donné le thème sombre choisi, quand je recharge une page éditeur, alors il reste sombre sans flash.
- Étant donné le clavier seul, quand je tabule sur l'accueil, alors les cinq cartes reçoivent le focus et Entrée ouvre chacune.

## Vérification
Playwright E8 (partie thème et accueil) sur desktop et mobile. Contrôle de contraste axe sur `/` dans les deux thèmes.

## Définition de terminé
Les six parcours partent de l'accueil. La bascule est persistante sur mobile et bureau. Aucun texte non anglais dans l'UI.
