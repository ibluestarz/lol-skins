import { Link } from 'react-router';
import { useCatalogInfo } from '../data/catalog.ts';
import { formatDate } from '../ui/format.ts';
import { SaveStatus } from './SaveStatus.tsx';
import { ThemeToggle } from './ThemeToggle.tsx';

const LOGO_LETTERS = 'M5.3 4.2v9.1h5.4M15.8 8.1a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2ZM27.1 6.3c-.7-.9-1.7-1.3-2.9-1.3-1.6 0-2.7.8-2.7 2 0 2.9 5.9 1.4 5.9 4.3 0 1.3-1.2 2.1-3 2.1-1.3 0-2.5-.5-3.2-1.5';
const LOGO_MASK =
  'M2.5 8.6C2.5 6.9 3.9 5.8 5.5 6c2.3.3 4.3 1.1 6.5 1.1s4.2-.8 6.5-1.1c1.6-.2 3 .9 3 2.6 0 3.8-2.3 7.9-5.6 7.9-1.9 0-2.8-1.6-3.9-1.6s-2 1.6-3.9 1.6c-3.3 0-5.6-4.1-5.6-7.9ZM6.4 10.4c1-1 2.8-1 3.9.2-1 1.2-2.9 1.2-3.9-.2Zm11.2 0c-1-1-2.8-1-3.9.2 1 1.2 2.9 1.2 3.9-.2Z';
const LOGO_MASK_POSITION = 'translate(1.6 9.7) scale(1.2)';

export type HeaderVariant = 'home' | 'selector' | 'editor' | 'plain';

interface HeaderProps {
  variant: HeaderVariant;
  /** Nom du mode courant (fil), hors accueil. */
  current?: string | undefined;
}

/**
 * Logo (T20) : « LoS » doré au-dessus du masque des skins de base (tracé de RarityIcon), sur fond bleu nuit, lisible
 * dans les deux thèmes. Même dessin que public/favicon.svg : modifier les deux ensemble.
 */
function BrandMark() {
  return (
    <svg width="34" height="34" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="7" fill="#0A1428" />
      <path d={LOGO_LETTERS} fill="none" stroke="#C8AA6E" strokeWidth="2.2" />
      <path d={LOGO_MASK} transform={LOGO_MASK_POSITION} fill="#EDE6D8" fillRule="evenodd" />
    </svg>
  );
}

/**
 * Barre commune (maquette : .los-bar). Le nom ramène à l'accueil sans effacer le brouillon ; le fil indique
 * le mode ; la pastille donne le patch du catalogue (« Imported catalog » dans le prototype, le numéro de patch
 * en production, design.md) ; l'état de sauvegarde (T11) précède la bascule de thème.
 */
export function Header({ variant, current }: HeaderProps) {
  const info = useCatalogInfo();
  return (
    <header className="los-bar">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Link to="/" className="los-brand" aria-label="LEAGUE OF SKINS, back to home">
        <BrandMark />
        <span>LEAGUE OF SKINS</span>
      </Link>
      {variant !== 'home' && current && (
        <>
          <span className="los-sep" aria-hidden="true" />
          <span className="los-crumb">{current}</span>
        </>
      )}
      <span className="los-spacer" />
      {info && (
        <span
          className="los-pill"
          title={`Skin catalog from Data Dragon ${info.version} and CommunityDragon ${info.cdragonPatch}, updated ${formatDate(info.syncedAt)}. Art loads from Data Dragon.`}
        >
          Patch {info.cdragonPatch}
        </span>
      )}
      <SaveStatus editor={variant === 'editor'} />
      <ThemeToggle />
    </header>
  );
}
