import type { RarityId } from '../domain/index.ts';
import epic from '../assets/rarity/gem-epic.png';
import exalted from '../assets/rarity/gem-exalted.png';
import legendary from '../assets/rarity/gem-legendary.png';
import mythic from '../assets/rarity/gem-mythic.png';
import transcendent from '../assets/rarity/gem-transcendent.png';
import ultimate from '../assets/rarity/gem-ultimate.png';

/**
 * Gemmes de rareté du client (CommunityDragon 16.23, `rarity-gem-icons`, 48 px de haut pour un rendu net
 * en 2x). Rare et Standard n'ont pas d'icône dans le client : seul leur libellé apparaît (design.md).
 */
const GEMS: Partial<Record<RarityId, string>> = { transcendent, exalted, ultimate, mythic, legendary, epic };

interface RarityIconProps {
  rarity: RarityId | null;
  /** Skin de base : masque au lieu d'une gemme. */
  base?: boolean;
  className?: string;
}

/** Décoratif : le nom de la rareté est toujours donné en texte (nom accessible de la carte, légendes). */
export function RarityIcon({ rarity, base = false, className = 'rarity-icon' }: RarityIconProps) {
  if (base) return <BaseMask className={className} />;
  const src = rarity ? GEMS[rarity] : undefined;
  if (!src) return null;
  return <img className={className} src={src} alt="" width={20} height={20} decoding="async" draggable={false} />;
}

/** Masque des skins de base : dessin maison (le client n'en fournit pas de fichier exploitable). Sans id interne : répété sur chaque carte. */
function BaseMask({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
      <path
        fill="#EDE6D8"
        fillRule="evenodd"
        stroke="#0A1428"
        strokeOpacity="0.45"
        strokeWidth="0.75"
        d="M2.5 8.6C2.5 6.9 3.9 5.8 5.5 6c2.3.3 4.3 1.1 6.5 1.1s4.2-.8 6.5-1.1c1.6-.2 3 .9 3 2.6 0 3.8-2.3 7.9-5.6 7.9-1.9 0-2.8-1.6-3.9-1.6s-2 1.6-3.9 1.6c-3.3 0-5.6-4.1-5.6-7.9ZM6.4 10.4c1-1 2.8-1 3.9.2-1 1.2-2.9 1.2-3.9-.2Zm11.2 0c-1-1-2.8-1-3.9.2 1 1.2 2.9 1.2 3.9-.2Z"
      />
    </svg>
  );
}
