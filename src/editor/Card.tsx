import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { type KeyboardEvent, memo, type MouseEvent, useContext, useState } from 'react';
import { imageUrl } from '../catalog/images.ts';
import type { CardKey, CardView, ModeId, UnavailableCard } from '../domain/index.ts';
import { CardBadgeContext } from './cardBadge.ts';
import { cardLabel, cardText, initials } from './cardText.ts';
import { cardDndId } from './dnd.ts';
import { RarityIcon } from './RarityIcon.tsx';
import './Card.css';

interface CardFaceProps {
  mode: ModeId;
  view: CardView | UnavailableCard;
}

/** Illustration, nom et rareté. Sert aussi à la carte flottante pendant un glisser (DragOverlay). */
export const CardFace = memo(function CardFace({ mode, view }: CardFaceProps) {
  const badgeOf = useContext(CardBadgeContext);
  if (!view.available) {
    return (
      <span className="card__face card__face--missing">
        <span className="card__caption">
          <span className="card__name">Unavailable entry</span>
        </span>
      </span>
    );
  }
  const text = cardText(mode, view);
  const badge = badgeOf(view);
  const src = imageUrl(view.champion, view.skin, 'loading');
  // Noms du catalogue (Riot) : noms propres, jamais traduits automatiquement (`translate="no"`).
  const subIsName = mode === 'best' && !view.skin.isBase;
  return (
    <span className="card__face">
      {/* `key` : un autre skin (mode best) repart d'un état « image chargée ». */}
      <CardArt key={src} src={src} fallback={initials(view.champion.name)} />
      <span className="card__caption">
        <RarityIcon rarity={text.rarity} base={view.skin.isBase} className="card__rarity" />
        <span className="card__name" translate="no">
          {text.title}
        </span>
        {/* Espace entre nom et sous-titre : le texte visible « Aatrox Base skin » figure dans le nom accessible (WCAG 2.5.3). */}
        {text.subtitle && (
          <>
            {' '}
            <span className="card__sub" translate={subIsName ? 'no' : undefined}>
              {text.subtitle}
            </span>
          </>
        )}
      </span>
      {/* Après la légende dans le DOM (affiché en haut par CSS) : le texte visible suit l'ordre du nom accessible (WCAG 2.5.3). */}
      {badge && (
        <>
          {' '}
          <span className="card__badge" translate="no">
            {badge}
          </span>
        </>
      )}
      <span className="card__grip" aria-hidden="true">
        <svg viewBox="0 0 16 16" width="14" height="14" focusable="false">
          <path d="M5 4.5 2 8l3 3.5M11 4.5 14 8l-3 3.5M2.5 8h11" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
    </span>
  );
});

function CardArt({ src, fallback }: { src: string; fallback: string }) {
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  if (state === 'failed') {
    return (
      <span className="card__art card__art--missing" aria-hidden="true">
        {fallback}
      </span>
    );
  }
  return (
    <span className="card__art" data-state={state}>
      <img
        src={src}
        alt=""
        width={308}
        height={560}
        loading="lazy"
        decoding="async"
        draggable={false}
        onLoad={() => {
          setState('ready');
        }}
        onError={() => {
          setState('failed');
        }}
      />
    </span>
  );
}

interface SortableCardProps {
  cardKey: CardKey;
  mode: ModeId;
  view: CardView | UnavailableCard;
  /** « tier S, position 2 of 5 » ou « Unranked ». */
  place: string;
  /** Rebond de dépôt en cours. */
  dropped: boolean;
  /** Action principale (clic, tap, Entrée) : MoveDialog ; T10 ouvre le sélecteur de skin en mode best. */
  onActivate: (key: CardKey) => void;
  /** Vrai juste après un glisser : le clic qui suit le dépôt n'ouvre rien. */
  suppressClick: () => boolean;
}

/**
 * Carte déplaçable : un seul vrai `<button>` (un arrêt de tabulation par carte).
 * Souris : glisser au-delà de 6 px, sinon clic. Tactile : appui de 200 ms, sinon défilement normal.
 * Clavier : Entrée ouvre l'action, Espace soulève la carte (flèches, puis Espace ou Entrée pour déposer, Échap pour annuler).
 */
export const SortableCard = memo(function SortableCard({ cardKey, mode, view, place, dropped, onActivate, suppressClick }: SortableCardProps) {
  const badgeOf = useContext(CardBadgeContext);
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

  return (
    <li
      ref={setNodeRef}
      className="card-slot"
      data-ghost={isDragging || undefined}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <button
        ref={setActivatorNodeRef}
        type="button"
        className="card"
        data-card-key={cardKey}
        data-dropped={dropped || undefined}
        {...attributes}
        {...listeners}
        aria-label={cardLabel(mode, view, place, view.available ? badgeOf(view) : null)}
        onClick={onClick}
        onKeyUp={onKeyUp}
      >
        <CardFace mode={mode} view={view} />
      </button>
    </li>
  );
});
