// T05 — URL d'image Data Dragon, depuis l'alias et le `num` (jamais l'index dans skins[], gaps G03).
// Les chemins sont sensibles à la casse : seul `skin.imageAlias` (correctif sourcé) remplace l'alias (gaps G11).
// Les images ne sont pas versionnées (gaps G05) et restent liées en direct (docs/policy.md Q1).

import type { Champion, ImageKind, Skin } from './schema.ts';

export const DDRAGON_IMG = 'https://ddragon.leagueoflegends.com/cdn/img/champion';

export function imageUrl(
  champion: Pick<Champion, 'alias'>,
  skin: Pick<Skin, 'num' | 'imageAlias'>,
  kind: ImageKind,
): string {
  const alias = skin.imageAlias?.[kind] ?? champion.alias;
  return `${DDRAGON_IMG}/${kind}/${alias}_${skin.num}.jpg`;
}

export const CDRAGON_ASSETS = 'https://raw.communitydragon.org';

/** Illustration d'une emote ou d'une icône, sur le patch figé du fichier (jamais « latest », gaps G09). */
export const collectibleImageUrl = (cdragonPatch: string, image: string): string =>
  `${CDRAGON_ASSETS}/${cdragonPatch}/plugins/rcp-be-lol-game-data/global/default/${image}`;

export const DDRAGON_CDN = 'https://ddragon.leagueoflegends.com/cdn';

/** Illustration d'un objet à collectionner : emote et icône sur CommunityDragon, objet du jeu sur Data Dragon (T22). */
export const collectibleImageOf = (type: 'emote' | 'icon' | 'item', cdragonPatch: string, image: string): string =>
  type === 'item' ? `${DDRAGON_CDN}/${image}` : collectibleImageUrl(cdragonPatch, image);
