# Politique de publication, mentions légales et sources

Livrable de T02, consommé par T04 (pied de page), T05 (sources et images), T14 (veille) et T15 (enregistrement, `/about`, mise en ligne). Les citations sont recopiées **mot pour mot** depuis les pages Riot et CommunityDragon. Seuls les passages utiles au produit sont repris, et chaque coupe est marquée `[…]`.

**Relevé du 27/11/2026.** `scripts/probe-sources.ts` et `pnpm policy:check` (T14, à chaque passage du workflow Catalog) vérifient que les deux mentions du §3 figurent toujours telles quelles sur les pages en ligne, et que leurs dates de mise à jour n'ont pas changé. Toute dérive fait échouer le script (code 1), et ce document doit alors être relu.

## 1. Statut d'enregistrement Riot

| Champ | Valeur |
|---|---|
| Statut | **Soumis** sur le Developer Portal le 29/11/2026, domaine vérifié ; revue Riot en attente (déclaré par Tristan). Pas encore approuvé |
| Responsable | Tristan (T15) |
| Clé d'API | Aucune. Le produit n'appelle pas l'API Riot : il ne lit que des fichiers statiques Data Dragon et CommunityDragon |
| Conséquence | **Aucune diffusion publique et `noindex` maintenu tant que Riot n'a pas approuvé le produit.** Le site est en ligne mais non annoncé (https://lol-skins.bluestarz.workers.dev, `X-Robots-Tag: noindex, nofollow`). Les environnements `staging` et la prévisualisation locale restent privés |

Historique (à compléter par T15, jamais présumé) :

| Date | Statut | Preuve |
|---|---|---|
| 27/11/2026 | Non enregistré | Déclaration de Tristan pendant T02 |
| 29/11/2026 | Vérification du domaine `lol-skins.bluestarz.workers.dev` demandée par Riot | Fichier `public/riot.txt` (code fourni par le portail), servi en `text/plain` à https://lol-skins.bluestarz.workers.dev/riot.txt. À garder en place pendant la revue |
| 29/11/2026 | Domaine vérifié | Portail : « Verification code found and validated! » (déclaré par Tristan) |
| 29/11/2026 | **Enregistrement soumis**, revue en attente | Soumission du produit sur le Developer Portal (déclaré par Tristan) |

## 2. Sources et dates

| Document | URL | Dernière mise à jour affichée | Rôle pour nous |
|---|---|---|---|
| General Policies | https://developer.riotgames.com/policies/general | LAST UPDATED: MAY 29, 2025 | Règles de tout produit tiers : mention obligatoire, enregistrement, monétisation |
| Game Specific (renvoi LoL) | https://developer.riotgames.com/policies/game-specific → https://developer.riotgames.com/docs/lol#game-policy | LAST UPDATED: AUGUST 21, 2026 | Cas d'usage approuvés ou refusés. Aucun ne vise un classement de skins |
| Legal Jibber Jabber (EN) | https://www.riotgames.com/en/legal | Last Updated: August 2018 | Licence fan, avis à afficher, interdits (marques, applis, commerce) |
| Jargon juridique (FR) | https://www.riotgames.com/fr/mentions-legales | Dernière mise à jour : août 2018 | Traduction française, **non contraignante pour l'UI**, qui est en anglais |
| Data Dragon | https://developer.riotgames.com/docs/lol#data-dragon | (page de docs non datée) | Source officielle des données et images |
| CommunityDragon, Asset paths | https://github.com/communitydragon/docs/blob/master/assets.md (lien de la page d'accueil de CommunityDragon ; l'ancienne adresse https://communitydragon.org/docs/assets répond 404 depuis le 29/11/2026, texte identique) | (non datée) | Source non officielle de la rareté et des gammes |

## 3. Textes à afficher (validés pour l'UI)

Le produit doit porter **deux** mentions. Le ticket n'en prévoyait qu'une, la General Policy. Legal Jibber Jabber §6 en exige une seconde dès que le projet est partagé.

### 3.1 Mention obligatoire des General Policies

Gabarit Riot, tel quel :

> [Your product] isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.

Texte UI (anglais, pied de page de **toutes** les pages, « readily visible to players ») :

```text
League of Skins isn't endorsed by Riot Games and doesn't reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games, and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
```

### 3.2 Avis Legal Jibber Jabber §6

Gabarit Riot, tel quel. La page en ligne contient un `&nbsp;` avant « Riot Games does not », ramené ici à une espace simple :

> [The title of your Project] was created under Riot Games' "Legal Jibber Jabber" policy using assets owned by Riot Games. Riot Games does not endorse or sponsor this project.

Texte UI (anglais, pied de page et `/about`) :

```text
League of Skins was created under Riot Games' "Legal Jibber Jabber" policy using assets owned by Riot Games. Riot Games does not endorse or sponsor this project.
```

### 3.3 Crédits des sources (rédaction propre, pas un texte Riot)

```text
Game data and artwork: Data Dragon by Riot Games. Skin lines, rarities, emotes and summoner icons: CommunityDragon, a community project not affiliated with Riot Games.
```

Règles d'implémentation (T04 et T15) :

- Les textes 3.1 et 3.2 sont rendus **à l'identique** : ni reformulation, ni traduction, ni troncature, ni texte masqué. Ils restent lisibles sur mobile (360 px), conformes au contraste RGAA/WCAG AA, et visibles en Light comme en Dark.
- Ils vivent dans une seule constante (`src/legal.ts`, T04), et un test E2E vérifie leur présence sur chaque route (scénario T15).
- Le nom du produit sert de variable. S'il change (voir R1), seule la constante change.

## 4. Extraits des règles applicables

### 4.1 General Policies, Core Policies

> Products cannot violate any laws
> Do not create or develop games utilizing Riot’s Intellectual Property (IP)
> No cryptocurrencies, no blockchain
> Products cannot closely resemble Riot’s games or products in style or function
> Use the following assets in the development and marketing of your product:
> Data Dragon
> Press Kit
> Using Riot logos, trademarks etc. from the Press Kit must be limited to those cases where such use is inevitable to serve the core value of the product
> […]
> You must post the following legal boilerplate to your product in a location that is readily visible to players

### 4.2 General Policies, Product Registration

> All products must be registered in, and audited by Riot Games through the Developer Portal
> Any new features or changes to a product must be audited through the product’s page in the Developer Portal
> Products should use supported services from Riot Games for data ingestion

### 4.3 General Policies, Monetization

> Your product cannot feature betting or gambling functionality.
> You may monetize your product as long as your product is registered on the Developer Portal and your product status is either Approved or Acknowledged.
> You must have a free tier of access for players, which may include advertising
> Your content must be transformative if you are charging players for it
> […]
> You may not place advertisements in Riot properties, which include in-game, loading screens, and the Riot Client.

### 4.4 Legal Jibber Jabber (extraits)

> We support players who use our intellectual property (“IP”) to create free fan projects for the benefit of the community (“Projects”). We’re generally on board with Projects that follow the rules outlined below, but we can still shut down any Project at any time if we decide it misinterprets these rules or uses our IP inappropriately.

> 3. No unauthorized games or apps.
> We prohibit the use of our IP in games and apps. Please do not take any part of our IP (e.g., character appearance, character abilities, maps, icons, items, etc.) and use it in a game or app. To be super clear: we do not allow any Projects on the Apple Store or Google Play Store unless they have either a written license agreement from us or a valid Riot API key and comply with our API Terms and Policies (described above).

> 5. Can I use Riot’s logos or trademarks?
> […] Unless you have a written license agreement with us, you may not use any of our logos or trademarks anywhere in your Project or on any website, advertising material, video, or other publication. You may not register domain names, social media accounts, or similar stuff that uses Riot Games or any of our trademarks, trade names, character names, etc. You may not use our trademarks or names related to our IP as keywords or internet search tags.

> 7. Can Riot use my Project?
> […] you agree that we may use, copy, modify, distribute, and make derivative works of your Project in any form, on a royalty-free, non-exclusive, irrevocable, transferable, sub-licensable, worldwide basis, for any purpose and without having to credit you, pay you anything, or obtain your approval.

### 4.5 Data Dragon (documentation officielle)

> Data Dragon is our way of centralizing League of Legends game data and assets, including champions, items, runes, summoner spells, and profile icons. All of which can be used by third-party developers. […] Updating Data Dragon after each League of Legends patch is a manual process, so it is not always updated immediately after a patch.

> Note that not all entries in the skins array will have a corresponding splash art. Some entries represent chromas, which do not have associated splash images.
> Entries in the skins array that are not base skins will include a parentSkin field. This field can be used to identify and filter out chromas, as base skins do not contain it.

### 4.6 CommunityDragon

Le pied de page du site affiche la même formule Legal Jibber Jabber :

> CommunityDragon was created under Riot Games' "Legal Jibber Jabber" policy using assets owned by Riot Games. Riot Games does not endorse or sponsor this project.

> Note: Files are sometimes reorganized by Riot. This page applies to the latest version.

## 5. Contraintes que le produit s'impose

| # | Contrainte | Source |
|---|---|---|
| C1 | Gratuit, sans palier payant, sans don, sans financement participatif, sans publicité. Aucune structure commerciale derrière le projet | LJJ §2 (pas de projet commercial, ni de crowdfunding), Monetization |
| C2 | Aucune monétisation tant que le statut n'est pas « Approved » ou « Acknowledged ». Même après, rien sans revue de cette page | Monetization |
| C3 | Pas de compte, pas de télémétrie, pas de donnée joueur. Le stockage local seulement (T11) | Choix produit, et pas de désanonymisation (Game Integrity) |
| C4 | Ni logo, ni marque Riot, ni icône du Press Kit dans l'UI, le favicon ou le partage social. Le logo du site (T20, un masque) a été dessiné par le porteur du projet ; à remplacer si Riot le demande. Seules les illustrations de skins (Data Dragon) apparaissent, car elles sont la valeur même du produit | Core Policies, LJJ §5 |
| C5 | Les deux mentions du §3 sur toutes les pages, à l'identique | Core Policies, LJJ §6 |
| C6 | Pas d'application de store (iOS ou Android), uniquement un site web | LJJ §3 |
| C7 | Données lues depuis Data Dragon (officiel). CommunityDragon sert à la rareté et aux gammes, absentes de Data Dragon, et depuis T19 aux noms, raretés et équipes des icônes, aux emotes et aux **illustrations** des deux types. Elle est créditée (§3.3). Dates de sortie : notes de patch et Universe (Riot). Voir Q2. Dates d'ajout des emotes et des icônes (T20) : CommunityDragon et Data Dragon. **T19 et T20 sont postérieurs au dossier envoyé à Riot le 29/11 : voir C9** | Product Registration (« supported services ») |
| C8 | Aucune fonction de pari, de classement compétitif ou d'avantage en jeu | Monetization, Game Integrity |
| C9 | Toute nouvelle fonction après l'enregistrement repasse par l'audit du portail. **À déclarer** : T19 et T20 (emotes, icônes, dates), puis T22 (mode « Items » : objets actuels et supprimés, noms et icônes Data Dragon, `docs/catalogue.md` §11). Rien n'a été envoyé à Riot | Product Registration |

## 6. Risques et points flous à poser à Riot

À envoyer via le Developer Portal lors de l'enregistrement (T15). Chaque réponse est archivée ici, avec sa date.

| # | Question | Pourquoi | Hypothèse de travail en attendant |
|---|---|---|---|
| R1 | **Le nom « League of Skins » et son futur domaine sont-ils acceptables ?** | LJJ §5 interdit les noms de domaine et comptes qui utilisent « any of our trademarks, trade names ». « League » renvoie directement à *League of Legends* | Le nom reste une variable (§3). Aucun domaine ni compte social n'est réservé avant la réponse. Un nom neutre de secours doit être prêt (T15) |
| Q1 | Peut-on **héberger nos propres copies** (redimensionnées, en WebP ou AVIF) des splash arts et des écrans de chargement Data Dragon, au lieu de les lier en direct ? | Les URL d'image Data Dragon ne sont pas versionnées (gaps G05). Les performances (T12) demandent des formats modernes | Liens directs vers `ddragon.leagueoflegends.com`, sans recompression, jusqu'à la réponse |
| Q2 | CommunityDragon (`skins.json`, `skinlines.json`, et depuis T19 `summoner-emotes.json`, `summoner-icons.json` et leurs illustrations) est-il acceptable pour la **rareté**, les **gammes**, les **emotes** et les **icônes**, qu'aucun service Riot n'expose ? | « Products should use supported services from Riot Games for data ingestion » | Oui, avec crédit. Sans cette source, les modes Skin Lines et Skin Rarity tombent. Repli prévu par T06 |
| Q3 | Un classement personnel de skins (tier list) sur un site web compte-t-il comme « app » au sens de LJJ §3 ? | LJJ §3 interdit l'IP dans les « games and apps » sans clé d'API ni licence | Non, c'est un projet fan web, gratuit et sans store. L'enregistrement prévu en T15 couvre aussi ce cas |
| Q4 | Faut-il une clé d'API (personnelle ou de production) alors que le produit n'appelle aucune API Riot ? | L'enregistrement passe par le portail, mais les cas d'usage décrits supposent une clé | Enregistrement sans clé, si le portail le permet |
| Q5 | Le partage d'un classement en image doit-il porter les mentions ? | L'export en image existe depuis le 29/11/2026 (T16) : l'image circule hors du site | **Décision de Tristan (29/11/2026)** : pas de mention sur l'image tant que le site n'est pas diffusé (seule l'adresse du site y figure). À revoir avec la réponse de Riot (question 6 envoyée avec l'enregistrement) et avant toute diffusion publique |

## 7. Ce que les tickets suivants reprennent

- **T04** : pied de page avec les mentions 3.1 et 3.2, et les crédits 3.3, visibles sur tous les thèmes.
- **T05** : Data Dragon comme seule source du catalogue. Images liées en direct (Q1), chaque URL vérifiée par HEAD, avec la casse corrigée seulement par `overrides.json` (gaps G11). Jamais de lecture de `data/*/mode/` (gaps G06).
- **T14** (fait) : la partie politique de `scripts/probe-sources.ts` est extraite dans `scripts/policy-watch.ts` (`pnpm policy:check`), lancée à **chaque** passage du workflow Catalog avant la synchro : une dérive des dates, des deux mentions (en ligne, ici, et dans `src/legal.ts`) ou des citations bloque la publication et ouvre l'issue `catalog-sync`. Le reste de la sonde (images, IDs de gammes figés en 16.23) n'y est pas : il échouerait par construction au premier nouveau patch.
- **T15** : enregistrement, réponses R1 et Q1 à Q5 archivées au §6, historique du §1 tenu à jour, `/about`. Aucune mise en ligne publique avant un statut écrit.
