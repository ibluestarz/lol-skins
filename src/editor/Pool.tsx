import { useDroppable } from '@dnd-kit/core';
import { SortableContext, type SortingStrategy } from '@dnd-kit/sortable';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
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

const isRarityId = (id: string): id is RarityId => (RARITY_IDS as readonly string[]).includes(id);

interface PoolProps {
  mode: ModeId;
  view: PoolView;
  /** Le glisser en cours vise la réserve. */
  targeted: boolean;
  droppedKey: CardKey | null;
  /** Carte à rendre visible malgré la pagination (retour en réserve, focus). */
  reveal: CardKey | null;
  onActivate: (key: CardKey) => void;
  onMove: (key: CardKey) => void;
  suppressClick: () => boolean;
  /** Recherche, tri, filtre de rareté, groupement (T09). */
  toolbar?: ReactNode;
  /**
   * Identité des options de la vue (recherche, tri, filtre, groupement) : quand elle change, la pagination
   * repart de la première page et les résultats apparaissent en fondu.
   */
  viewKey?: string;
  /** Texte de la recherche en cours, pour « Nothing unranked matches “…” ». */
  search?: string;
  /** Un filtre (recherche ou rareté) est actif. */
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

/**
 * Réserve « Unranked » (maquette : .los-pool) : barre d'outils, cartes (groupées par rareté ou par champion),
 * états « All ranked » et « No matching results », « Show more ».
 */
export function Pool({ mode, view, targeted, droppedKey, reveal, onActivate, onMove, suppressClick, toolbar, viewKey = '', search = '', filtering = false, onClearFilters }: PoolProps) {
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

  // Mémoïsé (T12) : un nouveau tableau d'ids à chaque rendu faisait re-mesurer dnd-kit et re-rendre toutes
  // les cartes du tableau, y compris celles d'un rang de 500 cartes, au moindre clic.
  const items = useMemo(() => view.groups.flatMap((g) => g.items), [view]);
  const revealAt = reveal === null ? -1 : items.findIndex((c) => c.key === reveal);
  const shown = Math.max(limit, revealAt + 1);
  const visible = useMemo(() => sliceGroups(view.groups, shown), [view, shown]);
  const visibleIds = useMemo(() => visible.flatMap((v) => v.items.map((c) => cardDndId(c.key))), [visible]);
  const rest = items.length - visibleIds.length;
  const grouped = view.grouping !== 'none';
  const total = view.unranked;
  const result = filtering ? `${view.matched} of ${total} shown` : `${total} ${total === 1 ? 'card' : 'cards'}${mode === 'best' ? ' · skin counts include base skins' : ''}`;

  const renderCards = (cards: readonly CardView[], labelledBy: string) => (
    <ul className="los-pool-grid" aria-labelledby={labelledBy}>
      {cards.map((card) => (
        <SortableCard
          key={card.key}
          cardKey={card.key}
          mode={mode}
          view={card}
          place="Unranked"
          dropped={droppedKey === card.key}
          onActivate={onActivate}
          onMove={onMove}
          suppressClick={suppressClick}
          lowPriority
        />
      ))}
    </ul>
  );

  let body: ReactNode;
  if (total === 0) {
    body = (
      <div className="los-empty">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
        <strong>All ranked</strong>
        <span>Every card in this tier list has a place. Drag one back here to unrank it.</span>
      </div>
    );
  } else if (view.matched === 0) {
    body = (
      <div className="los-empty">
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" focusable="false">
          <circle cx="11" cy="11" r="6.5" />
          <path d="M16 16l4.5 4.5" />
        </svg>
        <strong>No matching results</strong>
        <span>{search.trim() ? `Nothing unranked matches “${search.trim()}”` : 'Nothing unranked matches these filters'}. Ranked cards are not affected.</span>
        {onClearFilters && (
          <button type="button" className="los-btn" onClick={onClearFilters}>
            Clear search and filters
          </button>
        )}
      </div>
    );
  } else if (grouped) {
    body = (
      <SortableContext id={POOL_DND_ID} items={visibleIds} strategy={noShift}>
        {visible.map(({ group, items: cards }) => {
          const headingId = `pool-group-${group.id}`;
          return (
            <section key={group.id} aria-labelledby={headingId}>
              <h3 id={headingId} className="los-group">
                {view.grouping === 'rarity' && <RarityIcon rarity={isRarityId(group.id) ? group.id : null} base={group.id === 'base'} className="los-ri-md" />}
                <span translate={view.grouping === 'champion' ? 'no' : undefined}>{group.label}</span>
                <span className="los-count-pill">
                  {group.items.length}
                  <span className="los-sr"> {group.items.length === 1 ? 'card' : 'cards'}</span>
                </span>
              </h3>
              {renderCards(cards, `pool-title ${headingId}`)}
            </section>
          );
        })}
      </SortableContext>
    );
  } else {
    body = (
      <SortableContext id={POOL_DND_ID} items={visibleIds} strategy={noShift}>
        {renderCards(visible[0]?.items ?? [], 'pool-title')}
      </SortableContext>
    );
  }

  return (
    <section ref={setNodeRef} className={targeted ? "los-pool is-drop-pool" : "los-pool"} aria-labelledby="pool-title">
      <div className="los-toolbar" role="group" aria-label="Search, sort and filter unranked cards">
        <div className="los-pool-title">
          <h2 className="los-h3" id="pool-title">
            Unranked
          </h2>
          <span className="los-count-pill">
            {total}
            <span className="los-sr"> {total === 1 ? 'card' : 'cards'}</span>
          </span>
        </div>
        {toolbar}
        <p className="los-result" aria-live="polite">
          {result}
        </p>
      </div>
      <div className="los-pool-body">
        <div id={POOL_RESULTS_ID} ref={resultsRef}>
          {body}
        </div>
        {rest > 0 && view.matched > 0 && (
          <div className="los-more">
            <button
              type="button"
              className="los-btn"
              onClick={() => {
                setPage({ key: viewKey, limit: shown + POOL_PAGE });
              }}
            >
              Show more ({rest} left)
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
