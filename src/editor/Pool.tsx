import { useDroppable } from '@dnd-kit/core';
import { SortableContext, type SortingStrategy } from '@dnd-kit/sortable';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { RARITY_IDS } from '../catalog/schema.ts';
import type { CardKey, CardView, ModeId, PoolGroup, PoolView, RarityId } from '../domain/index.ts';
import { useReducedMotion } from '../ui/motion.ts';
import { SortableCard } from './Card.tsx';
import { cardDndId, POOL_DND_ID } from './dnd.ts';
import { RarityIcon } from './RarityIcon.tsx';

/** Cartes affichées d'abord, puis par lot (« Show more ») : une collection complète compte plus de 2 000 cartes. */
export const POOL_PAGE = 48;

/** Id de la zone des cartes (cible `aria-controls` de la barre d'outils). */
export const POOL_RESULTS_ID = 'pool-results';

/** La réserve suit son tri, pas l'ordre du glisser : ses cartes ne se décalent jamais (T08 étape 5). */
const noShift: SortingStrategy = () => null;

const fmt = (n: number): string => n.toLocaleString('en');
const isRarityId = (id: string): id is RarityId => (RARITY_IDS as readonly string[]).includes(id);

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
  /** Recherche, tri, filtre de rareté, groupement (T09). */
  toolbar?: ReactNode;
  /**
   * Identité des options de la vue (recherche, tri, filtre, groupement) : quand elle change, la pagination
   * repart de la première page et les résultats apparaissent en fondu.
   */
  viewKey?: string;
  /** Un filtre (recherche ou rareté) est actif : « No matching results » propose de l'effacer. */
  filtering?: boolean;
  onClearFilters?: () => void;
}

/** Groupes visibles : les `limit` premières cartes, découpées dans l'ordre des groupes. */
function sliceGroups(groups: readonly PoolGroup[], limit: number): { group: PoolGroup; items: readonly CardView[] }[] {
  const out: { group: PoolGroup; items: readonly CardView[] }[] = [];
  let left = limit;
  for (const group of groups) {
    if (left <= 0) break;
    const items = group.items.slice(0, left);
    left -= items.length;
    out.push({ group, items });
  }
  return out;
}

export function Pool({
  mode,
  view,
  targeted,
  returning,
  droppedKey,
  reveal,
  onActivate,
  suppressClick,
  toolbar,
  viewKey = '',
  filtering = false,
  onClearFilters,
}: PoolProps) {
  const { setNodeRef } = useDroppable({ id: POOL_DND_ID });
  // La page suit la vue : une autre recherche ou un autre tri repart des 48 premières cartes.
  const [page, setPage] = useState({ key: viewKey, limit: POOL_PAGE });
  const limit = page.key === viewKey ? page.limit : POOL_PAGE;
  const reduced = useReducedMotion();
  const resultsRef = useRef<HTMLDivElement>(null);
  const firstKey = useRef(viewKey);

  // Fondu court quand la vue change (pas au premier rendu, ni si le mouvement est réduit) : sans remonter les cartes.
  useEffect(() => {
    if (firstKey.current === viewKey) return;
    firstKey.current = viewKey;
    if (reduced) return;
    resultsRef.current?.animate([{ opacity: 0.4, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], {
      duration: 220,
      easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
    });
  }, [viewKey, reduced]);

  const items = view.groups.flatMap((g) => g.items);
  const revealAt = reveal === null ? -1 : items.findIndex((c) => c.key === reveal);
  const shown = Math.max(limit, revealAt + 1);
  const visible = sliceGroups(view.groups, shown);
  const visibleIds = visible.flatMap((v) => v.items.map((c) => cardDndId(c.key)));
  const rest = items.length - visibleIds.length;
  const grouped = view.grouping !== 'none';

  const renderCards = (cards: readonly CardView[]) =>
    cards.map((card) => (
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
    ));

  let body: ReactNode;
  if (view.unranked === 0) {
    body = (
      <div className="pool__state">
        <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" focusable="false">
          <path d="M5 12.5 10 17.5 19 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <p className="pool__state-title">All ranked</p>
        <p className="pool__state-text">Every card has a tier. Drag one here, or use Move to… → Back to Unranked.</p>
      </div>
    );
  } else if (view.matched === 0) {
    body = (
      <div className="pool__state">
        <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" focusable="false">
          <circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="m15 15 5 5M8 10.5h5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
        <p className="pool__state-title">No matching results</p>
        <p className="pool__state-text">
          None of the {fmt(view.unranked)} unranked {view.unranked === 1 ? 'card matches' : 'cards match'} these filters. Ranked cards are not searched.
        </p>
        {filtering && onClearFilters && (
          <button type="button" className="button pool__state-action" onClick={onClearFilters}>
            Clear filters
          </button>
        )}
      </div>
    );
  } else if (grouped) {
    body = (
      <SortableContext id={POOL_DND_ID} items={visibleIds} strategy={noShift}>
        <div className="pool__groups">
          {visible.map(({ group, items: cards }) => {
            const headingId = `pool-group-${group.id}`;
            return (
              <section key={group.id} className="pool__group" aria-labelledby={headingId}>
                <h3 id={headingId} className="pool__group-title">
                  {view.grouping === 'rarity' && <RarityIcon rarity={isRarityId(group.id) ? group.id : null} base={group.id === 'base'} className="pool__group-gem" />}
                  <span translate={view.grouping === 'champion' ? 'no' : undefined}>{group.label}</span>
                  <span className="pool__group-count">
                    {fmt(group.items.length)}
                    <span className="visually-hidden"> {group.items.length === 1 ? 'card' : 'cards'}</span>
                  </span>
                </h3>
                <ul className="pool__grid" aria-labelledby={`pool-title ${headingId}`}>
                  {renderCards(cards)}
                </ul>
              </section>
            );
          })}
        </div>
      </SortableContext>
    );
  } else {
    body = (
      <SortableContext id={POOL_DND_ID} items={visibleIds} strategy={noShift}>
        <ul className="pool__grid" aria-labelledby="pool-title">
          {renderCards(visible[0]?.items ?? [])}
        </ul>
      </SortableContext>
    );
  }

  return (
    <section ref={setNodeRef} className="pool" aria-labelledby="pool-title" data-targeted={targeted || undefined} data-returning={returning || undefined}>
      <div className="pool__bar">
        <h2 id="pool-title" className="pool__title">
          Unranked
          <span className="pool__count">
            {fmt(view.unranked)}
            <span className="visually-hidden"> {view.unranked === 1 ? 'card' : 'cards'}</span>
          </span>
        </h2>
        {toolbar}
        <p className="pool__meta">
          {view.unranked === 0 ? `All ${fmt(view.eligible)} ranked` : view.matched === view.unranked ? `${fmt(view.unranked)} of ${fmt(view.eligible)} cards` : `${fmt(view.matched)} matching · ${fmt(view.unranked)} unranked`}
        </p>
      </div>

      <p className="pool__return" aria-hidden="true">
        Drop to return to Unranked
      </p>

      <div id={POOL_RESULTS_ID} ref={resultsRef} className="pool__results">
        {body}
      </div>

      {rest > 0 && view.matched > 0 && (
        <div className="pool__more">
          <button
            type="button"
            className="button"
            onClick={() => {
              setPage({ key: viewKey, limit: shown + POOL_PAGE });
            }}
          >
            Show more
            <span className="pool__more-count">{fmt(rest)} left</span>
          </button>
        </div>
      )}
    </section>
  );
}
