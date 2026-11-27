import { RARITIES } from '../catalog/schema.ts';
import type { ModeId, PoolRarityFilter, PoolSort } from '../domain/index.ts';
import type { PoolState } from './poolState.ts';
import '../ui/search-field.css';
import './PoolToolbar.css';

/** Tris de la réserve (T09 étape 5). Le texte masqué complète le libellé visible pour les lecteurs d'écran. */
const SORTS: readonly { readonly id: PoolSort; readonly label: string; readonly hidden?: string }[] = [
  { id: 'az', label: 'A→Z', hidden: 'Champion ' },
  { id: 'za', label: 'Z→A', hidden: 'Champion ' },
  { id: 'skins', label: 'Most skins' },
  { id: 'skin', label: 'Skin name' },
  { id: 'rarity', label: 'Rarity' },
];

interface PoolToolbarProps {
  mode: ModeId;
  state: PoolState;
  onChange: (next: PoolState) => void;
  /** Valeurs du filtre de rareté présentes dans le périmètre, dans l'ordre d'affichage. */
  rarities: readonly PoolRarityFilter[];
  /** Id de la zone des cartes, pour `aria-controls`. */
  controls: string;
}

/**
 * Barre de la réserve (design.md, « Éditeur ») : recherche, tri segmenté, filtre de rareté, « Group by champion ».
 * Ne touche jamais les rangs ni la sélection : elle ne change que la vue de la réserve (T08 étape 5).
 */
export function PoolToolbar({ mode, state, onChange, rarities, controls }: PoolToolbarProps) {
  const set = (patch: Partial<PoolState>) => {
    onChange({ ...state, ...patch });
  };
  const skinModes = mode !== 'best';
  const groupLocked = state.sort === 'rarity';

  return (
    <div className="pool-tools">
      <div className="search-field pool-tools__search">
        <svg className="search-field__icon" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false">
          <circle cx="8.75" cy="8.75" r="5.25" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path d="m12.75 12.75 3.75 3.75" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        <input
          id="pool-search"
          type="search"
          className="search-field__input"
          aria-label="Search Unranked"
          aria-controls={controls}
          placeholder={skinModes ? 'Champion, skin, line or rarity' : 'Champion, skin or rarity'}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          value={state.search}
          onChange={(e) => {
            set({ search: e.target.value });
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && state.search) {
              e.preventDefault();
              set({ search: '' });
            }
          }}
        />
        {state.search && (
          <button
            type="button"
            className="search-field__clear"
            aria-label="Clear search"
            onClick={() => {
              set({ search: '' });
              document.getElementById('pool-search')?.focus();
            }}
          >
            <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" focusable="false">
              <path d="m6 6 8 8M14 6l-8 8" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </div>

      <fieldset className="seg" aria-controls={controls}>
        <legend className="visually-hidden">Sort Unranked</legend>
        {SORTS.map((s) => (
          <label key={s.id} className="seg__option">
            <input
              type="radio"
              name="pool-sort"
              className="seg__input"
              value={s.id}
              checked={state.sort === s.id}
              onChange={() => {
                set({ sort: s.id });
              }}
            />
            <span className="seg__label">
              {s.hidden && <span className="visually-hidden">{s.hidden}</span>}
              {s.label}
            </span>
          </label>
        ))}
      </fieldset>

      <div className="pool-tools__row">
        <label className="pool-tools__select">
          <span className="visually-hidden">Rarity</span>
          <select
            value={state.rarity ?? ''}
            aria-controls={controls}
            onChange={(e) => {
              const v = e.target.value;
              set({ rarity: v === '' ? null : (v as PoolRarityFilter) });
            }}
          >
            <option value="">All rarities</option>
            {rarities.map((r) => (
              <option key={r} value={r}>
                {r === 'base' ? 'Base skins' : (RARITIES.find((x) => x.id === r)?.label ?? r)}
              </option>
            ))}
          </select>
          <svg className="pool-tools__chevron" viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" focusable="false">
            <path d="m6 8 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </label>

        {skinModes && (
          <label className="pool-tools__check" data-locked={groupLocked || undefined}>
            <input
              type="checkbox"
              checked={state.group === 'champion' && !groupLocked}
              disabled={groupLocked}
              aria-describedby={groupLocked ? 'pool-group-hint' : undefined}
              onChange={(e) => {
                set({ group: e.target.checked ? 'champion' : 'none' });
              }}
            />
            <span className="pool-tools__box" aria-hidden="true">
              <svg viewBox="0 0 16 16" width="12" height="12" focusable="false">
                <path d="M3.5 8.5 6.5 11.5 12.5 4.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
            Group by champion
            {groupLocked && (
              <span id="pool-group-hint" className="visually-hidden">
                Not available with the Rarity sort, which groups by rarity.
              </span>
            )}
          </label>
        )}
      </div>
    </div>
  );
}
