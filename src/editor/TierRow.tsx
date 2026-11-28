import { useDroppable } from '@dnd-kit/core';
import { rectSortingStrategy, SortableContext } from '@dnd-kit/sortable';
import { memo, useMemo } from 'react';
import { type Catalog, type CardKey, type Draft, type Tier, resolveCard } from '../domain/index.ts';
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
  onMove: (key: CardKey) => void;
  onOpenMenu: (tierId: string) => void;
  suppressClick: () => boolean;
}

/** Un libellé de plus de deux caractères passe en petite taille (maquette : .los-tier-label.is-long). */
const isLongLabel = (label: string): boolean => [...new Intl.Segmenter('en', { granularity: 'grapheme' }).segment(label)].length > 2;

/**
 * Rang (maquette : .los-tier) : étiquette colorée, cartes, bouton ⋮. La liste des cartes est nommée par le titre
 * du rang (« Tier S ») et décrite par son nombre de cartes.
 */
export const TierRow = memo(function TierRow({ tier, draft, catalog, targeted, droppedKey, onActivate, onMove, onOpenMenu, suppressClick }: TierRowProps) {
  const { setNodeRef } = useDroppable({ id: tierDndId(tier.id) });
  const count = tier.items.length;
  const headingId = `tier-heading-${tier.id}`;
  const ids = useMemo(() => tier.items.map(cardDndId), [tier.items]);

  return (
    <li className="los-tier" style={{ viewTransitionName: `tier-${tier.id}` }}>
      <div className={isLongLabel(tier.label) ? 'los-tier-label is-long' : 'los-tier-label'} style={{ background: tier.color }}>
        <h2 id={headingId} className="los-tier-heading">
          <span className="los-sr">Tier </span>
          <span>{tier.label}</span>
        </h2>
      </div>
      <SortableContext id={tierDndId(tier.id)} items={ids} strategy={rectSortingStrategy}>
        <ul
          ref={setNodeRef}
          className={targeted ? 'los-tier-items is-drop-row' : 'los-tier-items'}
          aria-labelledby={headingId}
          aria-describedby={`${headingId}-count`}
        >
          {tier.items.map((key, i) => (
            <SortableCard
              key={key}
              cardKey={key}
              mode={draft.mode}
              view={resolveCard(catalog, draft, key)}
              place={`tier ${tier.label}, position ${i + 1} of ${count}`}
              dropped={droppedKey === key}
              onActivate={onActivate}
              onMove={onMove}
              suppressClick={suppressClick}
            />
          ))}
          {count === 0 && (
            <li className="los-tier-empty" aria-hidden="true">
              Drop cards here or use Move to…
            </li>
          )}
        </ul>
      </SortableContext>
      <span id={`${headingId}-count`} className="los-sr">
        {count === 0 ? 'Empty' : count === 1 ? '1 card' : `${count} cards`}
      </span>
      <button
        type="button"
        className="los-tier-menu"
        data-tier-menu={tier.id}
        aria-label={`Edit tier ${tier.label}`}
        aria-haspopup="dialog"
        onClick={() => {
          onOpenMenu(tier.id);
        }}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
          <circle cx="12" cy="5.5" r="1.6" />
          <circle cx="12" cy="12" r="1.6" />
          <circle cx="12" cy="18.5" r="1.6" />
        </svg>
      </button>
    </li>
  );
});
