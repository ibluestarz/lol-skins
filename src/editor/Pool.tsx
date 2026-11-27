import { useDroppable } from '@dnd-kit/core';
import { SortableContext, type SortingStrategy } from '@dnd-kit/sortable';
import { type ReactNode, useState } from 'react';
import type { CardKey, ModeId, PoolView } from '../domain/index.ts';
import { SortableCard } from './Card.tsx';
import { cardDndId, POOL_DND_ID } from './dnd.ts';

/** Cartes affichées d'abord, puis par lot (« Show more ») : une collection complète compte plus de 2 000 cartes. */
export const POOL_PAGE = 48;

/** La réserve suit son tri, pas l'ordre du glisser : ses cartes ne se décalent jamais (T08 étape 5). */
const noShift: SortingStrategy = () => null;

interface PoolProps {
  mode: ModeId;
  view: PoolView;
  /** Le glisser en cours vise la réserve. */
  targeted: boolean;
  /** Une carte venue d'un rang survole la réserve : elle y retournera au dépôt. */
  returning: boolean;
  droppedKey: CardKey | null;
  /** Carte à rendre visible malgré la pagination (retour en réserve, focus). */
  reveal: CardKey | null;
  onActivate: (key: CardKey) => void;
  suppressClick: () => boolean;
  /** Emplacement des outils de T09 (recherche, tri, filtre de rareté, groupement). */
  toolbar?: ReactNode;
}

export function Pool({ mode, view, targeted, returning, droppedKey, reveal, onActivate, suppressClick, toolbar }: PoolProps) {
  const { setNodeRef } = useDroppable({ id: POOL_DND_ID });
  const [limit, setLimit] = useState(POOL_PAGE);

  const items = view.groups.flatMap((g) => g.items);
  const revealAt = reveal === null ? -1 : items.findIndex((c) => c.key === reveal);
  const shown = Math.max(limit, revealAt + 1);
  const visible = items.slice(0, shown);
  const rest = items.length - visible.length;

  return (
    <section ref={setNodeRef} className="pool" aria-labelledby="pool-title" data-targeted={targeted || undefined} data-returning={returning || undefined}>
      <div className="pool__bar">
        <h2 id="pool-title" className="pool__title">
          Unranked
          <span className="pool__count">
            {view.unranked.toLocaleString('en')}
            <span className="visually-hidden"> {view.unranked === 1 ? 'card' : 'cards'}</span>
          </span>
        </h2>
        {toolbar}
        <p className="pool__meta">{view.unranked === 0 ? `All ${view.eligible.toLocaleString('en')} ranked` : `${view.matched.toLocaleString('en')} of ${view.eligible.toLocaleString('en')} cards`}</p>
      </div>

      <p className="pool__return" aria-hidden="true">
        Drop to return to Unranked
      </p>

      {view.unranked === 0 ? (
        <div className="pool__state">
          <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" focusable="false">
            <path d="M5 12.5 10 17.5 19 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <p className="pool__state-title">All ranked</p>
          <p className="pool__state-text">Every card has a tier. Drag one here, or use Move to… → Back to Unranked.</p>
        </div>
      ) : (
        <SortableContext id={POOL_DND_ID} items={visible.map((c) => cardDndId(c.key))} strategy={noShift}>
          <ul className="pool__grid" aria-labelledby="pool-title">
            {visible.map((card) => (
              <SortableCard
                key={card.key}
                cardKey={card.key}
                mode={mode}
                view={card}
                place="Unranked"
                dropped={droppedKey === card.key}
                onActivate={onActivate}
                suppressClick={suppressClick}
              />
            ))}
          </ul>
        </SortableContext>
      )}

      {rest > 0 && (
        <div className="pool__more">
          <button
            type="button"
            className="button"
            onClick={() => {
              setLimit(shown + POOL_PAGE);
            }}
          >
            Show more
            <span className="pool__more-count">{rest} left</span>
          </button>
        </div>
      )}
    </section>
  );
}
