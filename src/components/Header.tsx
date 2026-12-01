import { Link } from 'react-router';
import logo from '../assets/logo.png';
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

/** Logo (T20), dessiné par le porteur du projet : fond transparent, lisible dans les deux thèmes (design/logo.png). */
function BrandMark() {
  return <img className="los-logo" src={logo} alt="" width={36} height={36} decoding="async" draggable={false} />;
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
