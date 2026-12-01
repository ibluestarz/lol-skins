import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { type KeyboardEvent, memo, type MouseEvent, useContext, useState } from 'react';
import type { CardKey, CardView, ModeId, UnavailableCard } from '../domain/index.ts';
import { CardBadgeContext, CardReleaseContext } from './cardBadge.ts';
import { type CardImage, cardImage } from './cardImage.ts';
import { cardLabel, cardText, cardTitle, initials } from './cardText.ts';
import { cardDndId } from './dnd.ts';
import { RarityIcon } from './RarityIcon.tsx';

interface CardFaceProps {
  mode: ModeId;
  view: CardView | UnavailableCard;
  /** Réserve : images chargées après celles des rangs (`fetchpriority="low"`, T12). */
  lowPriority?: boolean;
}

/**
 * Contenu d'une carte (maquette : .los-card-art, .los-card-name, .los-card-sub) : loading screen recadré,
 * badge de gamme, gemme de rareté (ou masque des bases), nom sur deux lignes et sous-titre.
 * Sert aussi à la carte flottante pendant un glisser (DragOverlay).
 */
export const CardFace = memo(function CardFace({ mode, view, lowPriority = false }: CardFaceProps) {
  const badgeOf = useContext(CardBadgeContext);
  if (!view.available) {
    return (
      <>
        <span className="los-card-art" aria-hidden="true">
          <span className="los-ph" style={{ background: 'var(--surface2)', color: 'var(--muted)' }}>
            <span className="los-ph-mono">?</span>
            <span className="los-ph-note">Unavailable</span>
          </span>
        </span>
        <span className="los-card-name">Unavailable entry</span>{' '}
        <span className="los-card-sub">
          <span className="los-rar">No longer in the catalog</span>
        </span>
      </>
    );
  }
  const text = cardText(mode, view);
  const badge = badgeOf(view);
  const image = cardImage(view);
  const base = view.kind === 'skin' && view.skin.isBase;
  // Noms du catalogue (Riot) : noms propres, jamais traduits automatiquement (`translate="no"`).
  const subIsName = mode === 'best' && !base;
  return (
    <>
      <span className={image.square ? 'los-card-art is-square' : 'los-card-art'} aria-hidden="true">
        {/* `key` : un autre skin (mode best) repart d'un état « image chargée ». */}
        <CardArt key={image.src} image={image} mono={initials(view.kind === 'skin' ? view.champion.name : text.title)} lowPriority={lowPriority} />
        <RarityIcon rarity={text.rarity} base={base} className="los-ri" />
        {/* Année d'une réédition, en bas à droite, dessinée en CSS (data-year) : ce n'est pas du texte de la carte, le
            nom accessible la donne après le nom et la rareté (WCAG 2.5.3). */}
        {text.year && <span className="los-card-year" data-year={text.year} />}
      </span>
      {/* Badge de gamme (en haut à gauche de l'illustration à l'écran) : en tête du texte, comme en tête du nom
          accessible (WCAG 2.5.3 : le texte visible suit l'ordre du nom, y compris sous 700 px sans sous-titre). */}
      {badge && (
        <span className="los-badge" translate="no">
          {badge}
        </span>
      )}
      {badge && ' '}
      <span className="los-card-name" translate="no">
        {text.title}
      </span>
      {/* Espace entre nom et sous-titre : le texte visible « Aatrox Base skin » figure dans le nom accessible (WCAG 2.5.3). */}
      {text.subtitle && ' '}
      {text.subtitle && (
        <span className="los-card-sub">
          <span className="los-rar" translate={subIsName ? 'no' : undefined}>
            {text.subtitle}
          </span>
        </span>
      )}
    </>
  );
});

/** Illustration ; si elle ne charge pas, initiales et « Image unavailable » (maquette : State — image unavailable). */
function CardArt({ image, mono, lowPriority }: { image: CardImage; mono: string; lowPriority: boolean }) {
  const [failed, setFailed] = useState(false);
  if (failed || image.src === null) {
    return (
      <span className="los-ph" style={{ background: 'var(--surface2)', color: 'var(--muted)' }}>
        {/* Textes dessinés en CSS (data-text) : décoratifs, ils ne font pas partie du nom de la carte (WCAG 2.5.3). */}
        <span className="los-ph-mono" data-text={mono} />
        <span className="los-ph-note" data-text="Image unavailable" />
      </span>
    );
  }
  return (
    <img
      className="los-img"
      src={image.src}
      alt=""
      width={image.width}
      height={image.height}
      loading="lazy"
      decoding="async"
      fetchPriority={lowPriority ? 'low' : 'auto'}
      draggable={false}
      style={image.square ? { objectFit: 'contain' } : { objectPosition: '50% 12%' }}
      onError={() => {
        setFailed(true);
      }}
    />
  );
}

const MoveIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" />
  </svg>
);

interface SortableCardProps {
  cardKey: CardKey;
  mode: ModeId;
  view: CardView | UnavailableCard;
  /** « tier S, position 2 of 5 » ou « Unranked ». */
  place: string;
  /** Rebond de dépôt en cours. */
  dropped: boolean;
  /** Action principale (clic, tap, Entrée) : MoveDialog, ou en mode best le sélecteur de skin (T10). */
  onActivate: (key: CardKey) => void;
  /** Bouton « Move to… » de la carte (maquette : .los-card-move). */
  onMove: (key: CardKey) => void;
  /** Vrai juste après un glisser : le clic qui suit le dépôt n'ouvre rien. */
  suppressClick: () => boolean;
  /** Carte de la réserve : image en priorité basse. */
  lowPriority?: boolean;
}

/**
 * Carte déplaçable (maquette : .los-card). Le bouton principal porte le glisser : souris au-delà de 6 px, sinon
 * clic ; tactile après un appui long de 500 ms ; clavier : Entrée ouvre l'action, Espace soulève la carte (flèches,
 * puis Espace ou Entrée pour déposer, Échap pour annuler). Le second bouton ouvre « Move to… ».
 */
export const SortableCard = memo(function SortableCard({ cardKey, mode, view, place, dropped, onActivate, onMove, suppressClick, lowPriority = false }: SortableCardProps) {
  const badgeOf = useContext(CardBadgeContext);
  const releaseLabelOf = useContext(CardReleaseContext);
  const released = view.available ? releaseLabelOf(view) : null;
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: cardDndId(cardKey),
    attributes: { roleDescription: 'movable card' },
  });

  const onClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (suppressClick()) {
      event.preventDefault();
      return;
    }
    onActivate(cardKey);
  };
  // Espace soulève la carte (keydown, dnd-kit) : son keyup ne doit pas déclencher aussi un clic.
  const onKeyUp = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === ' ') event.preventDefault();
  };
  const name = view.available ? cardText(mode, view).title : 'unavailable entry';

  return (
    <li
      ref={setNodeRef}
      className={`los-card${dropped ? ' is-dropped' : ''}${isDragging ? ' is-ghost' : ''}`}
      title={released ? `${cardTitle(mode, view)} · ${released}` : cardTitle(mode, view)}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <button
        ref={setActivatorNodeRef}
        type="button"
        className="los-card-main"
        data-card-key={cardKey}
        {...attributes}
        {...listeners}
        aria-label={cardLabel(mode, view, place, view.available ? badgeOf(view) : null)}
        onClick={onClick}
        onKeyUp={onKeyUp}
      >
        <CardFace mode={mode} view={view} lowPriority={lowPriority} />
      </button>
      {/* Raccourci souris de la maquette (visible au survol) : hors tabulation et masqué aux lecteurs d'écran,
          qui ont déjà « Move to… » par Entrée sur la carte (ou par le sélecteur de skin en mode Best). */}
      <button
        type="button"
        className="los-card-move"
        aria-hidden="true"
        title={`Move ${name} to…`}
        tabIndex={-1}
        onClick={() => {
          onMove(cardKey);
        }}
      >
        <MoveIcon />
      </button>
    </li>
  );
});
