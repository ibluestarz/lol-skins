# T15 — Enregistrement Riot, mentions, livraison et suivi

**Dépend de :** T02, T14 · **Statut :** À faire · **Responsable :** Tristan

## Objectif
Mettre en ligne publiquement en conformité avec les règles de Riot, puis suivre le produit patch après patch.

## Étapes
1. Page `/about` (en anglais) : projet de fan indépendant, gratuit, sans compte ni télémétrie, crédits Data Dragon et CommunityDragon, contact.
2. Mention légale : texte en vigueur recopié depuis la page Riot (le texte du prototype est à revérifier), visible sur toutes les pages.
3. Enregistrer le produit sur le Developer Portal et documenter le statut réel (soumis, en revue, approuvé) avec la date dans `docs/policy.md`. **Aucune diffusion publique avant ce statut documenté.**
4. En cas de doute sur les visuels ou les sources, poser la question à Riot et l'archiver.
5. Checklist de mise en ligne : domaine, HTTPS, environnement production, catalogue sain, E2E sur prod, 404, robots et sitemap, métadonnées.
6. Contrôle après déploiement : les six modes, Swain et Fizz, thèmes, mobile.
7. Procédure du patch suivant : vérifier le passage planifié, le rapport de rapprochement et `reports/gaps.md`.

## Scénarios
- Étant donné la production, quand j'ouvre n'importe quelle page, alors la mention légale et les crédits sont visibles.

## Vérification
Checklist signée avec responsable, date et statut réel de chaque ligne.

## Définition de terminé
Checklist complète. Le statut Riot est documenté sans être présumé. Le contrôle après déploiement et la procédure du patch suivant sont écrits.
