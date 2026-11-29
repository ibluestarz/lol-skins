# T16 — Exporter une tier list en image

**Dépend de :** T08, T09, T15 · **Statut :** Fait (vérifié) · **Demande :** Tristan, 29/11/2026 (recette sur iPhone)

## Objectif
Une fois la tier list terminée, la télécharger ou la copier en image (PNG ou PDF), avec en grand le mode (« SKIN LINES », « SELECTED CHAMPIONS »…), en sous-titre les éléments choisis, et l'adresse du site en petit en bas.

## Réalisation
- Bouton « Export » dans la barre d'outils de l'éditeur (icône seule sous 700 px), dialogue « Export tier list » : aperçu, « Download PNG », « Download PDF », « Copy image », « Share… » (iPhone : enregistrer dans Photos).
- `src/export/model.ts` (pur) : titre, sous-titre (`scopeChips`, partagé avec la barre de périmètre), rangs et cartes comme dans l'éditeur (skin choisi en Best), adresse du site (`location.host`), nom de fichier.
- `src/export/layout.ts` (pur) : mise en page, largeur ajustée au rang le plus rempli (6 à 10 cartes par ligne), échelle ×2 réduite pour tenir dans la surface maximale d'un canvas iOS.
- `src/export/render.ts` : rendu canvas, polices et couleurs du thème courant ; portraits Data Dragon chargés en CORS (`Access-Control-Allow-Origin: *`, vérifié le 29/11) : rien n'est copié ni hébergé (`docs/policy.md` Q1). Illustration introuvable : initiales, et le dialogue le dit.
- `src/export/pdf.ts` (pur) : PDF d'une page avec l'image JPEG, écrit sans dépendance.
- Rendu et PDF chargés à la demande (`import()`), hors du paquet de l'éditeur (T12).
- Choix : la réserve n'est pas exportée. Pas de mention Riot sur l'image (décision de Tristan le 29/11, site non diffusé ; `docs/policy.md` Q5).
- Recette iPhone (29/11) : le dialogue débordait (largeur desktop appliquée sur téléphone) et le doigt faisait défiler la tier list derrière. Corrigé : largeur desktop au-dessus de 700 px seulement, aperçu borné, actions en 2 × 2, page bloquée pendant un dialogue sur téléphone ; E2E dédié (mobile et WebKit).

## Vérification
- Unitaires `src/export/export.test.ts` (modèle par mode, entrée indisponible, découpe du texte, largeur, échelle, PDF dont la table des références pointe sur chaque objet) ; couverture incluse dans le seuil de 90 %.
- E2E `tests/e2e/export.spec.ts` : rien de classé → explication ; aperçu, PNG (signature), PDF (`%PDF-1.4`), toasts, retour du focus ; copie dans le presse-papiers (Chromium) ; axe dans les deux thèmes. Projets desktop, mobile et WebKit.
- Image réelle relue à l'œil (Fizz + Swain, vraies illustrations).
