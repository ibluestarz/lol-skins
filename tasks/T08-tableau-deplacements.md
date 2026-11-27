# T08 — Tableau, édition des rangs et trois modes de déplacement

**Dépend de :** T04, T07 · **Statut :** À faire

## Objectif
Déplacer et réordonner les cartes à la souris, au tactile et au clavier. Ajouter, renommer, recolorer, monter, descendre ou supprimer un rang.

## Périmètre
`TierBoard`, `TierRow`, `Card`, `Pool` (zone de dépôt), `MoveDialog`, `TierMenu`, `Toast`. dnd-kit.

## Entrées
Vues Editor-Best, Mobile-Editor et Mobile-Move du canvas. `domain/ranking.ts`.

## Sorties
Composants, tests Playwright souris, tactile et clavier.

## Étapes
1. dnd-kit : `PointerSensor` avec seuil de 6 px (le clic reste un clic), `TouchSensor` avec délai de 200 ms et tolérance de 8 px (le défilement tactile reste normal), `KeyboardSensor`.
2. Emplacement fantôme pointillé cyan, de la taille d'une carte, inséré à la position exacte de dépôt. Rebond cyan de 420 ms sur la carte déposée. Défilement automatique près des bords, dépôt vers la réserve.
2 bis. Cartes de 96 × 120 (66 × 84 sur mobile) : loading screen cadré sur le visage, nom sur deux lignes, icône de rareté du client en bas à gauche (masque pour les bases). Étiquette de rang colorée, lettre de 40 px, fond de rang calme (`--well`).
3. MoveDialog : choix du rang, position (première, −, +, dernière), retour en réserve. Dialogue nommé, Échap, retour du focus, annonce.
4. TierMenu : renommer, 8 couleurs, monter et descendre, supprimer. Si le rang est rempli : « N cards will return to Unranked », puis toast avec Undo.
5. Le tri de la réserve ne touche jamais les rangs.

## Scénarios
- Étant donné une carte en réserve, quand je clique sans bouger, alors l'action principale s'ouvre ; quand je glisse de 10 px, alors le glisser commence.
- Étant donné un téléphone, quand je fais défiler la page par-dessus des cartes, alors aucun glisser ne démarre.
- Étant donné un rang D hors écran, quand j'utilise Move to… → D → dernière position, alors la carte y va et l'annonce le dit.
- Étant donné le rang S contenant 3 cartes, quand je le supprime et confirme, alors les 3 cartes retournent en réserve et Undo les remet.

## Vérification
Playwright E5 et scénarios ci-dessus sur `desktop-1440` et `mobile-360`. Test manuel sur iOS Safari et Android Chrome.

## Définition de terminé
Souris, tactile et clavier déplacent et réordonnent les cartes. L'édition des rangs est complète.
