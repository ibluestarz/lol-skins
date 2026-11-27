import { useDroppable } from '@dnd-kit/core';
import { rectSortingStrategy, SortableContext } from '@dnd-kit/sortable';
import { memo } from 'react';
import { type Catalog, type CardKey, type Draft, type Tier, TIER_INK, resolveCard } from '../domain/index.ts';
import { SortableCard } from './Card.tsx';
import { cardDndId, tierDndId } from './dnd.ts';

interface TierRowProps {
  tier: Tier;
  draft: Draft;
  catalog: Catalog;
  /** Le glisser en cours vise ce rang. */
  targeted: boolean;
  droppedKey: CardKey | null;
  onActivate: (key: CardKey) => void;
  onOpenMenu: (tierId: string) => void;
  suppressClick: () => boolean;
}

/** Un libellé d'une ou deux lettres garde la lettre de 40 px ; au-delà, la taille baisse pour tenir dans l'étiquette. */
const isShortLabel = (label: string): boolean => [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(label)].length <= 2;

export const TierRow = memo(function TierRow({ tier, draft, catalog, targeted, droppedKey, onActivate, onOpenMenu, suppressClick }: TierRowProps) {
  const { setNodeRef } = useDroppable({ id: tierDndId(tier.id) });
  const count = tier.items.length;
  const headingId = `tier-heading-${tier.id}`;

  return (
    <li
      className="tier"
      data-targeted={targeted || undefined}
      style={{ '--tier': tier.color, '--tier-ink': TIER_INK, viewTransitionName: `tier-${tier.id}` }}
    >
      <div className="tier__label">
        <h2 id={headingId} className="tier__name" data-long={!isShortLabel(tier.label) || undefined}>
          <span className="visually-hidden">Tier </span>
          {tier.label}
        </h2>
      </div>
      <SortableContext id={tierDndId(tier.id)} items={tier.items.map(cardDndId)} strategy={rectSortingStrategy}>
        <ul ref={setNodeRef} className="tier__cards" aria-labelledby={headingId} aria-describedby={`${headingId}-count`}>
          {tier.items.map((key, i) => (
            <SortableCard
              key={key}
              cardKey={key}
              mode={draft.mode}
              view={resolveCard(catalog, draft, key)}
              place={`tier ${tier.label}, position ${i + 1} of ${count}`}
              dropped={droppedKey === key}
              onActivate={onActivate}
              suppressClick={suppressClick}
            />
          ))}
          {count === 0 && (
            <li className="tier__empty" aria-hidden="true">
              Drop cards here or use Move to…
            </li>
          )}
        </ul>
      </SortableContext>
      <span id={`${headingId}-count`} className="visually-hidden">
        {count === 0 ? 'Empty' : count === 1 ? '1 card' : `${count} cards`}
      </span>
      <button
        type="button"
        className="tier__menu"
        data-tier-menu={tier.id}
        aria-label={`Edit tier ${tier.label}`}
        aria-haspopup="dialog"
        onClick={() => {
          onOpenMenu(tier.id);
        }}
      >
        <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false">
          <circle cx="10" cy="4.5" r="1.7" fill="currentColor" />
          <circle cx="10" cy="10" r="1.7" fill="currentColor" />
          <circle cx="10" cy="15.5" r="1.7" fill="currentColor" />
        </svg>
      </button>
    </li>
  );
});
