# T17 — Filtre par genre, « Select all » des Skin Lines, titre de l'image exportée

**Dépend de :** T09, T16 · **Statut :** Fait (vérifié) · **Demande :** Tristan, 29/11/2026

## Objectif
1. Skin Lines : tout sélectionner d'un coup.
2. Réserve de chaque tier list : choisir le genre du champion (Femme, les deux, Homme) avec un interrupteur à trois positions qui change de couleur ; un champion sans genre ou non renseigné apparaît dans les deux cas (tier lists « waifu / husbando »).
3. Export : le titre modifié par le joueur devient le titre de l'image ; sinon, le titre de base.

## Réalisation
- `src/catalog/genders.ts` : aucune source ne donne le genre d'un champion. Table tenue à la main d'après les pronoms des biographies officielles de Riot (67 championnes, 99 champions au 16.23) ; 7 champions sans genre ou incertains (Fiddlesticks, Nocturne, Kog'Maw, Kindred, Naafiri, Zaahen, Locke) et tout nouveau champion sont absents, donc visibles dans les deux cas.
- Domaine : option `gender` de `pool()` (`src/domain/search.ts`), sur le champion de la carte ; `PoolState.gender`, compté comme filtre (« N of M shown », « Clear search and filters »).
- `PoolToolbar` : interrupteur « Gender » (radios natives, glissement et couleur selon la position).
- `SelectorPage` : « Select all » / « Clear all » (gammes affichées pendant une recherche), toast.
- `src/export/model.ts` : titre libre si `draft.title` diffère du titre par défaut ; le mode passe en tête du sous-titre ; titre sur deux lignes au plus.

## Vérification
- Unitaires : `src/domain/gender.test.ts` (table, règle « les deux cas », filtre en Best et par skin), `src/export/export.test.ts` (titre modifié, vidé, long).
- E2E : `filters.spec.ts` (Female / Both / Male, comptes, recherche sans résultat puis remise à zéro, clavier, axe ; Select all, Clear all, sélection pendant une recherche, création de la tier list), `export.spec.ts` (titre modifié dans l'aperçu et le nom de fichier).
- Rendu relu à l'œil (desktop sombre et clair, 360 px) ; références visuelles mises à jour.

## Retours du 29/11 (après mise en ligne)
- Genres tranchés par Tristan : Fiddlesticks, Nocturne, Kog'Maw, Zaahen et Locke hommes ; Kindred et Naafiri femmes. Les 173 champions sont renseignés (69 / 104) ; seul un nouveau champion apparaît dans les deux cas.
- Interrupteur en icônes (♀, mixte, ♂) au lieu des mots.
- Listes « Sort » et « Rarity » : composant `Select` dans la DA (la liste native s'ouvrait en blanc sur le thème sombre). Clavier complet (flèches, Home/End, lettre, Entrée, Échap, Tab), axe sans violation, E2E `filters.spec.ts` ; aide de test `choose()`.

