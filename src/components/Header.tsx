import { Link } from 'react-router';
import { useCatalogInfo } from '../data/catalog.ts';
import { formatDate } from '../ui/format.ts';
import { SaveStatus } from './SaveStatus.tsx';
import { ThemeToggle } from './ThemeToggle.tsx';

export type HeaderVariant = 'home' | 'selector' | 'editor' | 'plain';

interface HeaderProps {
  variant: HeaderVariant;
  /** Nom du mode courant (fil), hors accueil. */
  current?: string | undefined;
}

/** Losange du logo (maquette : .los-brand). */
function BrandMark() {
  return (
    <svg width="26" height="26" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true" focusable="false">
      <path d="M16 2.5 29.5 16 16 29.5 2.5 16Z" />
      <path d="M10 12h12M11.5 16h9M13.5 20h5" />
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
