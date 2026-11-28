import { useState } from 'react';
import { Link } from 'react-router';
import { modeHref, splashUrl, type ModeInfo } from '../home/modes.ts';
import './ModeCard.css';

interface ModeCardProps {
  mode: ModeInfo;
  /** Première carte visible : image prioritaire (LCP). */
  priority?: boolean;
  /** Nombre de cartes classées dans le brouillon du mode (T11). Masqué tant qu'il est absent. */
  draftCount?: number | undefined;
}

/**
 * Carte d'accueil : un lien (navigation). Son nom accessible est son texte visible, titre puis phrase
 * (WCAG 2.5.3, « label in name » : la commande vocale « Skin Lines » doit fonctionner).
 * L'illustration est décorative (alt vide) : le titre porte le sens.
 */
export function ModeCard({ mode, priority = false, draftCount }: ModeCardProps) {
  const [image, setImage] = useState<'loading' | 'loaded' | 'failed'>('loading');

  return (
    <Link
      to={modeHref(mode)}
      className="mode-card"
      data-mode={mode.id}
    >
      <span className="mode-card__media" data-image={image}>
        {image !== 'failed' && (
          <img
            src={splashUrl(mode)}
            alt=""
            width={1215}
            height={717}
            loading={priority ? 'eager' : 'lazy'}
            fetchPriority={priority ? 'high' : 'auto'}
            decoding="async"
            style={{ objectPosition: mode.focal }}
            onLoad={() => { setImage('loaded'); }}
            onError={() => { setImage('failed'); }}
          />
        )}
      </span>
      <div className="mode-card__body">
        {draftCount !== undefined && draftCount > 0 && <span className="mode-card__draft">Draft: {draftCount} ranked</span>}
        <h3 className="mode-card__title">
          {mode.title}
        </h3>
        <p className="mode-card__blurb">
          {mode.blurb}
        </p>
      </div>
      <span className="mode-card__go" aria-hidden="true">
        <svg viewBox="0 0 20 20" width="18" height="18" focusable="false">
          <path d="M4 10h11M11 5.5 15.5 10 11 14.5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </Link>
  );
}
