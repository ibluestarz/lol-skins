// Filtre « Champion gender » de la réserve (demande de Tristan, 29/11/2026 : tier lists « waifu / husbando »).
//
// Aucune source de données ne donne le genre d'un champion (ni Data Dragon ni CommunityDragon). Table tenue à la main,
// d'après les pronoms qu'emploie Riot dans la biographie officielle de chaque champion (relevé du 29/11/2026, 16.23) ;
// les cas sans genre évident (Fiddlesticks, Nocturne, Kog'Maw, Kindred, Naafiri, Zaahen, Locke) ont été tranchés par
// Tristan le 29/11. Règle du porteur du projet : un champion absent de la table apparaît dans les DEUX cas (Femme et
// Homme) ; un nouveau champion, absent par définition, apparaît donc partout jusqu'à son ajout ici.

export type ChampionGender = 'female' | 'male';

const FEMALE = [
  'Ahri', 'Akali', 'Ambessa', 'Anivia', 'Annie', 'Ashe', 'Aurora', 'Belveth', 'Briar', 'Caitlyn', 'Camille', 'Cassiopeia',
  'Diana', 'Elise', 'Evelynn', 'Fiora', 'Gwen', 'Illaoi', 'Irelia', 'Janna', 'Jinx', 'Kaisa', 'Kalista', 'Karma',
  'Katarina', 'Kayle', 'Kindred', 'Leblanc', 'Leona', 'Lillia', 'Lissandra', 'Lulu', 'Lux', 'Mel', 'MissFortune', 'Morgana',
  'Naafiri', 'Nami', 'Neeko', 'Nidalee', 'Nilah', 'Orianna', 'Poppy', 'Qiyana', 'Quinn', 'RekSai', 'Rell', 'Renata', 'Riven',
  'Samira', 'Sejuani', 'Senna', 'Seraphine', 'Shyvana', 'Sivir', 'Sona', 'Soraka', 'Syndra', 'Taliyah', 'Tristana',
  'Vayne', 'Vex', 'Vi', 'Xayah', 'Yunara', 'Yuumi', 'Zeri', 'Zoe', 'Zyra',
] as const;

const MALE = [
  'Aatrox', 'Akshan', 'Alistar', 'Amumu', 'Aphelios', 'AurelionSol', 'Azir', 'Bard', 'Blitzcrank', 'Brand', 'Braum',
  'Chogath', 'Corki', 'Darius', 'Draven', 'DrMundo', 'Ekko', 'Ezreal', 'Fiddlesticks', 'Fizz', 'Galio', 'Gangplank', 'Garen', 'Gnar',
  'Gragas', 'Graves', 'Hecarim', 'Heimerdinger', 'Hwei', 'Ivern', 'JarvanIV', 'Jax', 'Jayce', 'Jhin', 'Karthus',
  'Kassadin', 'Kayn', 'Kennen', 'Khazix', 'Kled', 'KogMaw', 'KSante', 'LeeSin', 'Locke', 'Lucian', 'Malphite', 'Malzahar', 'Maokai',
  'MasterYi', 'Milio', 'MonkeyKing', 'Mordekaiser', 'Nasus', 'Nautilus', 'Nocturne', 'Nunu', 'Olaf', 'Ornn', 'Pantheon', 'Pyke',
  'Rakan', 'Rammus', 'Renekton', 'Rengar', 'Rumble', 'Ryze', 'Sett', 'Shaco', 'Shen', 'Singed', 'Sion', 'Skarner',
  'Smolder', 'Swain', 'Sylas', 'TahmKench', 'Talon', 'Taric', 'Teemo', 'Thresh', 'Trundle', 'Tryndamere', 'TwistedFate',
  'Twitch', 'Udyr', 'Urgot', 'Varus', 'Veigar', 'Velkoz', 'Viego', 'Viktor', 'Vladimir', 'Volibear', 'Warwick',
  'Xerath', 'XinZhao', 'Yasuo', 'Yone', 'Yorick', 'Zaahen', 'Zac', 'Zed', 'Ziggs', 'Zilean',
] as const;

const BY_ALIAS = new Map<string, ChampionGender>([
  ...FEMALE.map((a): [string, ChampionGender] => [a, 'female']),
  ...MALE.map((a): [string, ChampionGender] => [a, 'male']),
]);

/** Genre d'un champion par son alias Data Dragon ; `null` : sans genre, incertain ou nouveau (visible dans les deux cas). */
export function championGender(alias: string): ChampionGender | null {
  return BY_ALIAS.get(alias) ?? null;
}

/** `true` si le champion passe le filtre (`null` = pas de filtre ; un champion sans genre passe toujours). */
export function matchesGender(alias: string, filter: ChampionGender | null): boolean {
  if (filter === null) return true;
  const g = championGender(alias);
  return g === null || g === filter;
}

export const GENDER_TABLE = { female: FEMALE, male: MALE } as const;
