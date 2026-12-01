import { useState } from 'react';
import { Link } from 'react-router';
import { modeHref, splashUrl, type ModeInfo } from '../home/modes.ts';

interface ModeCardProps {
  mode: ModeInfo;
  /** Première carte visible : image prioritaire (LCP). */
  priority?: boolean;
  /** Nombre de cartes classées dans le dernier brouillon du mode (T11). Masqué à 0. */
  draftCount?: number | undefined;
}

const VARIANT: Partial<Record<ModeInfo['id'], string>> = { best: ' is-hero', rarity: ' is-wide', emotes: ' is-items', icons: ' is-items' };

/** Initiales du repli quand le splash manque (maquette : .los-ph-mono). */
const mono = (name: string): string => {
  const w = name.replace(/'/g, '').split(/\s+/).filter(Boolean);
  return ((w.length > 1 ? (w[0]?.[0] ?? '') + (w[1]?.[0] ?? '') : (w[0] ?? '').slice(0, 2)) || '?').toUpperCase();
};

/**
 * Carte d'accueil (maquette : .los-mode) : un lien de navigation. Son nom accessible est son texte visible,
 * titre puis phrase puis action (WCAG 2.5.3 : la commande vocale « Skin Lines » fonctionne). L'illustration
 * et son étiquette sont décoratives.
 */
export function ModeCard({ mode, priority = false, draftCount }: ModeCardProps) {
  const [failed, setFailed] = useState(false);
  const hasDraft = draftCount !== undefined && draftCount > 0;
  return (
    <Link to={modeHref(mode)} className={`los-mode${VARIANT[mode.id] ?? ''}`} data-mode={mode.id}>
      {mode.thumbs ? (
        <span className="los-mode-thumbs" aria-hidden="true">
          {mode.thumbs.map((src) => (
            <Thumb key={src} src={src} />
          ))}
        </span>
      ) : failed ? (
        <span className="los-ph" aria-hidden="true">
          <span className="los-ph-mono" style={{ fontSize: 72, opacity: 0.55 }}>
            {mono(mode.art)}
          </span>
        </span>
      ) : (
        <img
          className="los-img"
          src={splashUrl(mode)}
          alt=""
          width={1215}
          height={717}
          decoding="async"
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
          style={{ objectPosition: mode.focal }}
          onError={() => {
            setFailed(true);
          }}
        />
      )}
      <span className="los-mode-scrim" aria-hidden="true" />
      {!mode.thumbs && (
        <span className="los-mode-tag" aria-hidden="true">
          {mode.art}
        </span>
      )}
      <span className="los-mode-text">
        <span className="los-mode-name">{mode.title}</span>
        <span className="los-mode-desc">{mode.blurb}</span>
        <span className="los-mode-foot">
          <span className="los-mode-go">
            {mode.action}
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </span>
          {hasDraft && <span className="los-mode-draft">Draft: {draftCount} ranked</span>}
        </span>
      </span>
    </Link>
  );
}

/** Vignette d'une emote ou d'une icône (T19) ; une image absente laisse simplement sa place vide. */
function Thumb({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <img
      src={src}
      alt=""
      width={256}
      height={256}
      loading="lazy"
      decoding="async"
      onError={() => {
        setFailed(true);
      }}
    />
  );
}
