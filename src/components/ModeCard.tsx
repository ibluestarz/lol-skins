import { type CSSProperties, type RefObject, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { type Frame, frameImage, isPhoneCard, MAX_ZOOM, targetFor } from '../home/framing.ts';
import { modeHref, splashUrl, type ModeInfo } from '../home/modes.ts';

/** Taille des splashes Data Dragon. */
const SPLASH = { width: 1215, height: 717 } as const;

/**
 * Cadrage mesuré (T21) : la carte change de forme avec l'écran ; à chaque taille, le visage est replacé hors du
 * texte. Avant la première mesure (et sans ResizeObserver), le point focal en pourcentage de la maquette s'applique.
 */
function useFrame(ref: RefObject<HTMLElement | null>, mode: ModeInfo): Frame | null {
  const [frame, setFrame] = useState<Frame | null>(null);
  const { subject, large } = mode;
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || !subject || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      const box = { width: el.clientWidth, height: el.clientHeight };
      if (box.width <= 0 || box.height <= 0) return;
      const own = isPhoneCard(box) ? undefined : large;
      setFrame(frameImage(box, SPLASH, subject, own?.target ?? targetFor(box), own?.maxZoom ?? MAX_ZOOM));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, [ref, subject, large]);
  return frame;
}

function imageStyle(mode: ModeInfo, frame: Frame | null): CSSProperties {
  if (!frame || !mode.subject) return { objectPosition: mode.focal };
  return {
    inset: 'auto',
    left: frame.left,
    top: frame.top,
    width: frame.width,
    height: frame.height,
    maxWidth: 'none',
    objectFit: 'fill',
    // Le léger zoom du survol part du visage.
    transformOrigin: `${mode.subject.x * frame.width}px ${mode.subject.y * frame.height}px`,
  };
}

interface ModeCardProps {
  mode: ModeInfo;
  /** Première carte visible : image prioritaire (LCP). */
  priority?: boolean;
  /** Nombre de cartes classées dans le dernier brouillon du mode (T11). Masqué à 0. */
  draftCount?: number | undefined;
}

const VARIANT: Partial<Record<ModeInfo['id'], string>> = { best: ' is-hero', rarity: ' is-wide', emotes: ' is-items', icons: ' is-items', items: ' is-items' };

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
  const cardRef = useRef<HTMLAnchorElement>(null);
  const frame = useFrame(cardRef, mode);
  const hasDraft = draftCount !== undefined && draftCount > 0;
  return (
    <Link ref={cardRef} to={modeHref(mode)} className={`los-mode${VARIANT[mode.id] ?? ''}`} data-mode={mode.id}>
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
          style={imageStyle(mode, frame)}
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
