# T21 — Cadrage des illustrations de l'accueil

**Dépend de :** T04 · **Statut :** Fait (vérifié) · **Demande :** Tristan, 04/12/2026 (« on ne voit pas la tête de Ahri », adapter au téléphone et à l'ordinateur)

## Constat
Un seul point focal en pourcentage par image, alors que la forme des cartes varie de 480 × 544 (grande carte) à 1280 × 150 (bandeau Skin Rarity) et 332 × 128 (téléphone). En production : tête de Risen Legend Ahri coupée dans le bandeau ; sur téléphone, Swain, les deux Ahri et Jinx coupés ou sous le texte.

## Réalisation
- `src/home/modes.ts` : `subject`, le visage de chaque illustration en fractions de l'image, relevé sur une grille et vérifié par une croix sur l'image.
- `src/home/framing.ts` (pur, testé) : `frameImage` place le visage au point visé de la carte (`targetFor` : à droite sur les cartes basses, où le texte est à gauche ; tiers haut ailleurs), zoom juste nécessaire, au plus 1,8×, jamais de bord vide.
- `src/components/ModeCard.tsx` : mesure de la carte (ResizeObserver) ; le point focal de la maquette sert avant la première mesure. Le zoom du survol part du visage.
- Écart noté dans `design/claude/design.md` (« Mise en œuvre »).

## Vérification
- Vitest : 50 cas (6 illustrations × 8 tailles mesurées en production, plus le plafond de zoom).
- E2E `home.spec.ts` : dans le navigateur, chaque visage est dans sa carte, à droite du texte sur les cartes basses, sans bord vide (ordinateur et mobile).
- Captures avant / après à 1440, 1000 et 360 px relues : six visages visibles sur téléphone, Ahri visible dans le bandeau.
