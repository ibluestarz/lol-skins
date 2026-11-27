# T10 — Sélecteur du meilleur skin, en réserve et dans un rang

**Dépend de :** T08, T09 · **Statut :** À faire

## Objectif
En mode Best, choisir l'illustration d'un champion sans jamais changer sa place.

## Périmètre
`SkinPicker` : popover ancré, dialogue centré en repli, panneau bas sur mobile.

## Entrées
Vues Picker-Swain, After-Replace et Mobile-Picker. Méthode `choose()` du prototype.

## Sorties
Composant et tests.

> Note de T08 : l'action principale d'une carte (clic, tap, Entrée) passe par `onActivate(key)` dans `src/editor/Editor.tsx` et ouvre aujourd'hui MoveDialog. En mode `best`, elle doit ouvrir le SkinPicker. Réutiliser `Dialog` (`src/components/Dialog.tsx` : modal natif, panneau bas sous 700 px, `data-autofocus`) et `describePosition` (`src/editor/dnd.ts`) pour « S, 1 of 2 ». Le bouton « Move <champ> to… » peut appeler `openMove(key)`.

## Étapes
1. Ouverture au clic sur la carte : galerie centrée de 1120 px. Sous 700 px : panneau bas, grille à deux colonnes, sans aperçu.
2. À gauche, un grand aperçu du skin survolé ou ciblé (splash, nom, icône et nom de rareté, gammes, « Current choice »). À droite, une grille de cartes splash entièrement cliquables : base en premier (« <Champion> — Base skin »), puis les skins dans l'ordre de `num`, avec le nom complet et la rareté. Le choix actuel a un contour cyan et une coche.
3. Choix → `choice[champ]` (la base supprime l'entrée), fermeture, retour du focus sur la carte, toast « … Position unchanged: S, 1 of 2 » avec Undo.
4. Bouton « Move <champ> to… » dans le pied du sélecteur.

## Scénarios
- Étant donné Swain en S position 1, quand je choisis Crystal Rose, alors Swain est toujours en S position 1 et il existe une seule carte Swain.
- Étant donné Fizz jamais modifié, quand je le glisse directement en A, alors il affiche sa base.
- Étant donné le sélecteur ouvert, quand j'appuie sur Échap, alors il se ferme et le focus revient sur la carte.

## Vérification
Playwright E1.

## Définition de terminé
Changer le skin de Swain classé conserve exactement sa place.
