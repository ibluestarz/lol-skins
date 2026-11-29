# Répétition de la publication du catalogue (T14)

Généré par `pnpm catalog:rehearsal` le 2026-11-29, en 1295 s. Sources réelles (Data Dragon, CommunityDragon), transformées par `scripts/catalog/scenarios.ts` ; staging = `wrangler dev --env staging` (configuration Worker et `_headers` de Cloudflare) dans une copie isolée du dépôt, avec un historique git local pour le retour arrière. Chaque déploiement = build de production + redémarrage du Worker ; chaque contrôle = `smoke` (manifeste, catalogue, empreinte recalculée, pages, cache, noindex).

Verdict : **✔ toutes les étapes conformes**

| # | Étape | Attendu | Obtenu | ✔ |
|---:|---|---|---|---|
| 0 | État de départ : X pas encore sorti | publié, X absent | published, X absent | ✔ |
| 1 | Patch : X arrive, sa gamme pas encore | publié, déployé, X sans famille | published → publish, X familles [] | ✔ |
| 2 | Gammes publiées en retard | publié (même version), X rattaché | published → publish, X familles [project] | ✔ |
| 2 | E2E @smoke contre le staging (catalogue réel) | tous verts | 8 verts | ✔ |
| 3 | Passage sans changement | inchangé, aucun déploiement (E10 : 2 puis 0) | unchanged → none, 2 déploiements — aucune image interrogée | ✔ |
| 4 | Jeu invalide (base de Naafiri absente) | échec, rien d’écrit, staging inchangé (E7) | failed → fail (code 1), staging 0cf65bb38567… — champions sans base : Naafiri | ✔ |
| 5 | skinlines.json en 503, contenu identique | inchangé, noms vérifiés gardés (E6) | unchanged → none, namesVerified true | ✔ |
| 6 | Retour arrière (rollback=true) | état 1 servi, empreinte 2 retirée | staging e2ae2b9d7aec… (état 1 e2ae2b9d7aec…), retirées 0cf65bb38567… | ✔ |
| 7 | Passage suivant le retour arrière | retirée, aucun déploiement | rejected → none, staging e2ae2b9d7aec… | ✔ |
