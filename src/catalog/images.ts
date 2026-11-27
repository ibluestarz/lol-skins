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
