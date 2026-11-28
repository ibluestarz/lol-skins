# T11 — Sauvegarder, restaurer, annuler et migrer les brouillons

**Dépend de :** T07–T10 · **Statut :** Fait (vérifié)

## Objectif
Ne jamais perdre le travail d'un joueur et l'informer quand la sauvegarde échoue.

## Périmètre
`data/storage.ts`, `domain/migrate.ts`, pile Undo, Reset, état de sauvegarde dans le header.

## Entrées
Clé `league-of-skins:v1` du prototype : `{ v, theme, drafts, lastScope, savedAt }`.

> Note de T04 : le thème est déjà stocké seul sous `league-of-skins:theme` (`"light"` ou `"dark"`), lu par le script inline d'`index.html` avant le premier rendu (`src/theme/resolve.ts`). Si T11 le range dans `v1`, il faut migrer cette clé **et** mettre à jour le script inline, sinon le flash revient.

## Sorties
Module de stockage, migrations, tests.

## Étapes
1. Écriture débouncée à 300 ms après chaque changement validé. `try/catch` → état « Not saved — browser storage is unavailable. Keep this tab open. »
2. Restauration au chargement : toast « Draft restored — N cards ranked » à la première ouverture.
3. Undo : 30 états par brouillon (déplacement, changement de skin, rang, reset).
4. Reset : dialogue de confirmation, puis action annulable.
5. Migration : `schemaVersion` et `catalogVersion`. Les clés disparues deviennent « Unavailable entry ». Les nouvelles clés arrivent en réserve. Un brouillon neuf n'a aucun classement imposé.

## Scénarios
- Étant donné un classement, quand je ferme le navigateur puis le rouvre, alors le brouillon et le thème sont là.
- Étant donné `setItem` qui lève une exception, alors l'état d'erreur s'affiche et le travail reste en mémoire.
- Étant donné un brouillon v1 et le catalogue v2 d'E7, alors positions et choix sont conservés.

## Vérification
Playwright E1 (rechargement), E6 (stockage) et E7.

## Définition de terminé
Rechargement, changement de mode et changement de patch testés.

---

## Livré (28/11/2026)

| Fichier | Contenu |
|---|---|
| `src/data/storage.ts` (+ test) | Lecture et écriture de `league-of-skins:v1` : `{ v: 1, drafts, lastScope, quarantine, savedAt }`. Chaque écriture relit le stockage et ne remplace que les brouillons modifiés par l'onglet (fusion). Toute erreur du navigateur (quota, stockage bloqué) donne `null` ou `ok: false`, jamais une exception. Un contenu illisible est d'abord recopié sous `league-of-skins:v1:corrupt`. Contient aussi l'état de sauvegarde (`idle`, `saved`, `error`) affiché par l'en-tête. |
| `src/domain/migrate.ts` (+ test) | `migrateDraft(key, stored, catalog)` : `parseDraftKey` → `tryCanonicalize` → refus d'une clé non canonique → migrations de schéma (`MIGRATIONS[n]`, vide en v1) → réparation (ids, libellés et couleurs de rang, clés hors de leur espace, choix mal formés) → `dedupe`. Le résultat porte `catalogVersion` du catalogue courant et un rapport (`fromCatalog`, `unavailable`, `lostChoices`, `repaired`, `ranked`, `changed`). Ne lève jamais d'exception. `toStored` et `storedRankedCount` (compteur sans catalogue). |
| `src/editor/history.ts` (+ test) | Pile pure : 30 états, Redo, fusion des modifications de même `tag` à moins de 1 s d'écart (saisie du nom d'un rang). |
| `src/editor/draftStore.ts` | Même API pour T08 à T10 (`useDraft`, `hasDraft`, `useDraftKeys`, `openNeighbour`). Ajoute : lecture du stockage au démarrage (sans catalogue), migration paresseuse à la première ouverture, écriture débouncée à 300 ms et immédiate sur `pagehide` ou `visibilitychange` (page masquée), reprise des brouillons écrits par un autre onglet (`storage`), mise de côté d'un brouillon illisible avant de le remplacer. `update(fn, meta)` alimente la pile. `useHistory`, `useDraftSummary`, `lastScopeOf`, `takeRestoreNotice`. |
| `src/editor/HistoryBar.tsx`, `ResetDialog.tsx`, `Editor.tsx`, `Editor.css` | Barre « History » : Undo, Redo, Reset (cibles de 44 px sur mobile, `aria-disabled` pour garder le focus, infobulle « Undo: Fizz moved to S, 1 of 1 (Ctrl+Z) », icônes animées). Raccourcis Ctrl/⌘+Z, Ctrl+Shift+Z et Ctrl+Y, ignorés dans les champs de saisie, les dialogues et pendant un glisser. Toast « Undone: … » avec l'action inverse, rebond et révélation de la carte concernée. Reset passe par un dialogue de confirmation (focus sur « Keep tier list »), puis un toast avec Undo. Chaque modification porte un libellé lisible. |
| `src/components/SaveStatus.tsx` / `.css`, `Header.tsx` / `.css` | État de sauvegarde dans l'en-tête (`role=status`). Dans l'éditeur, « Saved » avec une pastille cyan qui pulse à chaque écriture. Sur toutes les pages, l'erreur « Not saved — browser storage is unavailable. Keep this tab open. » en `--danger`, avec une secousse brève ; sur mobile, elle occupe une ligne pleine largeur. |
| `src/pages/HomePage.tsx`, `src/selector/SelectorPage.tsx` | Badge « Draft: N ranked » de l'accueil (dernier brouillon ouvert du mode). Sans `?scope=`, le sélecteur reprend le dernier périmètre ouvert du mode, et le CTA affiche « Open tier list ». |
| `tests/e2e/persistence.spec.ts` | E1 (rechargement, thème, toast unique, badge, sélecteur ; écriture sur `pagehide`), E6 (`setItem` qui lève une exception), E7 (catalogue 16.24.1 servi par `page.route`), Undo, Redo et Reset. 5 scénarios × 2 projets, 3 passages (30/30). |

## Remise en question du ticket et décisions

| # | Ticket | Décision | Raison |
|---|---|---|---|
| D1 | Entrée `{ v, theme, drafts, lastScope, savedAt }` | Le thème **reste sous `league-of-skins:theme`** (T04). `v1` = `{ v, drafts, lastScope, quarantine, savedAt }`. | Le script inline d'`index.html` lit le thème avant le premier rendu. Le loger dans `v1` l'obligerait à analyser tous les brouillons (des dizaines de Ko en Full Collection) avant de peindre, et à dupliquer plus de logique dans le script (avertissement de T04). Le scénario « le brouillon et le thème sont là » est couvert par E1. Le prototype n'a jamais été publié : aucune clé de thème `v1` n'existe chez un joueur. |
| D2 | `drafts` | Clé = `draftKey`, valeur = `DraftData` (sans `mode` ni `scope`, que la clé porte déjà, D8). | Une seule source pour le périmètre. |
| D3 | « Migration » | Migration **paresseuse**, brouillon par brouillon, à sa première ouverture une fois le catalogue chargé. L'accueil et le sélecteur lisent les données brutes sans catalogue. | Pas d'attente du catalogue pour le badge ni pour « Open tier list », et pas de migration des brouillons qu'on n'ouvre pas. |
| D4 | « Ne jamais perdre le travail » | Écriture **fusionnée** (relecture, puis remplacement des seuls brouillons modifiés), reprise des brouillons d'un autre onglet, copie d'un contenu illisible (`:corrupt`), mise de côté (`quarantine`) d'un brouillon impossible à migrer (schéma plus récent, données invalides) avant de le remplacer. | Deux onglets ne s'écrasent plus, et une donnée inattendue n'est jamais effacée en silence. |
| D5 | « Écriture débouncée à 300 ms » | En plus : écriture **immédiate** sur `pagehide` et quand la page est masquée (`visibilitychange`). | Fermer l'onglet dans les 300 ms qui suivent une action perdait cette action (testé par E1). |
| D6 | « Undo : 30 états » | 30 états **et Redo**. Raccourcis clavier. Fusion de la saisie d'un nom de rang en une seule entrée. Le Undo d'un toast (rang supprimé, skin, Reset) dépile la pile si l'action est encore la dernière, sinon il fait une restauration ciblée, elle-même annulable. | Taper « Legendary » aurait consommé 9 des 30 états. Annuler depuis le toast et depuis la barre donne le même résultat. |
| D7 | « État de sauvegarde » `role=status` | Le texte annoncé ne change qu'entre « Saved » et l'erreur. La pulsation de chaque écriture est décorative. Si le stockage est bloqué dès la lecture, l'erreur s'affiche avant toute modification. | Un lecteur d'écran n'entend pas « Saved » après chaque déplacement. |
| D8 | `lastScope` | Dernier brouillon ouvert de chaque mode : il alimente le badge « Draft: N ranked » et la pré-sélection du sélecteur. | Il permet de reprendre où l'on en était depuis l'accueil. |
| D9 | « Clés disparues → Unavailable entry » | Elles restent à leur place. « Back to Unranked » les retire du brouillon (la réserve est dérivée du catalogue). Un choix de skin disparu est **conservé** et s'affiche sur la base (`resolveCard`). Le toast de restauration ajoute « · 1 entry is no longer in patch 16.24.1 ». | Le choix revient si le skin revient. Le joueur sait pourquoi une carte a changé. |
| D10 | Clé stockée non canonique (règles antérieures) | Refusée (`non-canonical-key`) et laissée telle quelle dans le stockage, jamais fusionnée. | Fusionner pourrait écraser un brouillon existant (contrat T09 d'`openNeighbour`). |
| D11 | — | Correctifs annexes : « 1 champion » au singulier dans l'en-tête de l'éditeur ; `.button--danger` déplacé dans `base.css` (partagé par TierMenu et Reset) ; l'assertion qui suit l'Undo de suppression de rang dans `editor.spec.ts` attend désormais la transition de vue (`expect.poll`), car elle échouait par intermittence. | — |

## Vérification

- `CI=1 pnpm check` : lint, typecheck, 337 tests unitaires (couverture ≥ 90 %, `migrate.ts` 95 %, `storage.ts` 94 %), catalogue, familles, build, E2E sur desktop-1440 et mobile-360.
- `persistence.spec.ts` : 3 passages, 30/30. Axe sans violation bloquante en état d'erreur et dialogue Reset ouvert.
- Captures d'écran sombre et clair, 1440 et 360 px : barre History, dialogue Reset, toast « Draft restored », erreur de sauvegarde.

## Pour la suite

- **T12** : `toStored` sérialise un brouillon Full Collection (2 140 clés) à chaque écriture débouncée ; c'est négligeable aujourd'hui, à mesurer avec un tableau très rempli.
- **T13** : vérifier à la main VoiceOver et TalkBack sur l'état de sauvegarde et la barre History, et un vrai quota plein (Safari en navigation privée).
- **T14** : un nouveau patch déclenche la migration E7 ; le toast nomme le patch.
- Les maquettes et le prototype sont toujours absents (G01) : l'interface suit `design/claude/design.md` et les composants existants.

## Alignement sur la maquette (28/11/2026, après livraison)

Les maquettes et le prototype ont été fournis après la livraison (`design/claude/LEAGUE OF SKINS.html`, vues « State — draft restored » et « State — local save failed »). Les comportements de T11 suivent maintenant le prototype :

| Point | Avant | Maintenant (prototype) |
|---|---|---|
| Reset | Remettait les rangs S à D par défaut et effaçait les choix de skin | Vide les rangs. Les rangs eux-mêmes, le titre et les choix de skin restent. Confirmation `alertdialog` « Reset this tier list? » (« Reset tier list » / « Cancel »), puis le toast « Tier list reset. Every card is back in Unranked. » avec Undo. `reset()` du domaine renvoie le même objet s'il n'y a rien à vider |
| Undo / Redo | Barre « History » (Undo, Redo, Reset) et toast « Undone: … » | Undo, Add tier et Reset dans l'en-tête de l'éditeur (`.los-tools`). Undo est annoncé (« Last change undone… »), sans toast. Redo reste disponible au clavier |
| État de sauvegarde | « Saved » et une pastille | « Saved on this device » avec une icône coche, dans l'éditeur ; l'erreur « Not saved — browser storage is unavailable. Keep this tab open. » avec une icône d'alerte, et une version courte lue par les lecteurs d'écran |
| Restauration | « Draft restored — N cards ranked » | « Draft restored — N cards ranked. » ; après un patch, « 1 entry is no longer in patch 16.24.1. » est ajouté |
| Titre | Non modifiable | Champ modifiable (80 caractères au plus, `retitle`). Une saisie compte comme une seule entrée d'Undo ; un titre vidé reprend le titre par défaut du prototype (« My Full Collection », « Fizz skins », « Fizz + Swain »…) |
| Déplacements | Toast « … moved to S, 2 of 3 » | Annonce invisible « … moved to tier S, position 2 of 3. », sans toast |

La décision D1 (thème sous sa propre clé) est maintenue : le prototype range le thème dans `v1`, mais le script inline d'`index.html` devrait alors analyser tous les brouillons avant le premier rendu.
