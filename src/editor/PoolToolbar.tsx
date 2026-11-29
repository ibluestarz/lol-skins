import { useId } from 'react';
import type { ChampionGender } from '../catalog/genders.ts';
import { RARITIES } from '../catalog/schema.ts';
import type { ModeId, PoolRarityFilter, PoolSort } from '../domain/index.ts';
import type { PoolState } from './poolState.ts';

/** Tris de la réserve (maquette : liste « Sort »). */
const SORTS: readonly { readonly id: PoolSort; readonly label: string }[] = [
  { id: 'az', label: 'A → Z' },
  { id: 'za', label: 'Z → A' },
  { id: 'skins', label: 'Most skins' },
  { id: 'skin', label: 'Skin name' },
  { id: 'rarity', label: 'Rarity' },
];

/** Filtre de rareté (maquette : liste « Rarity », toutes les raretés puis les bases). */
const RARITY_FILTERS: readonly { readonly id: PoolRarityFilter; readonly label: string }[] = [
  ...RARITIES.map((r) => ({ id: r.id, label: r.label })),
  { id: 'base', label: 'Base skins' },
];

/** Interrupteur à trois positions (demande du 29/11) : gauche Female, milieu Both, droite Male. */
const GENDERS: readonly { readonly id: ChampionGender | null; readonly label: string; readonly key: string }[] = [
  { id: 'female', label: 'Female', key: 'female' },
  { id: null, label: 'Both', key: 'both' },
  { id: 'male', label: 'Male', key: 'male' },
];

function GenderSwitch({ value, onChange, controls }: { value: ChampionGender | null; onChange: (g: ChampionGender | null) => void; controls: string }) {
  const name = useId();
  const current = GENDERS.find((g) => g.id === value)?.key ?? 'both';
  return (
    <fieldset className="los-gender" data-value={current} aria-controls={controls}>
      <legend className="los-gender-legend">Gender</legend>
      <span className="los-gender-track">
        <span className="los-gender-thumb" aria-hidden="true" />
        {GENDERS.map((g) => (
          <label key={g.key} className="los-gender-opt">
            <input
              type="radio"
              name={name}
              value={g.key}
              checked={g.id === value}
              onChange={() => {
                onChange(g.id);
              }}
            />
            <span>{g.label}</span>
          </label>
        ))}
      </span>
    </fieldset>
  );
}

interface PoolToolbarProps {
  mode: ModeId;
  state: PoolState;
  onChange: (next: PoolState) => void;
  /** Id de la zone des cartes, pour `aria-controls`. */
  controls: string;
}

/**
 * Outils de la barre de la réserve (maquette : .los-toolbar) : recherche, tri, filtre de rareté, genre du champion
 * (29/11, hors maquette : un champion sans genre connu apparaît dans les deux cas) et, hors mode
 * Best et hors tri par rareté (qui groupe déjà), « Group by champion ». Ne touche jamais les rangs.
 */
export function PoolToolbar({ mode, state, onChange, controls }: PoolToolbarProps) {
  const set = (patch: Partial<PoolState>) => {
    onChange({ ...state, ...patch });
  };
  const canGroup = mode !== 'best' && state.sort !== 'rarity';

  return (
    <>
      <div className="los-search">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" focusable="false">
          <circle cx="11" cy="11" r="6.5" />
          <path d="M16 16l4.5 4.5" />
        </svg>
        <input
          id="pool-search"
          type="search"
          aria-label="Search unranked cards"
          aria-controls={controls}
          placeholder={mode === 'best' ? 'Search champions or skins' : 'Search skins or champions'}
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
            className="los-clear"
            aria-label="Clear search"
            onClick={() => {
              set({ search: '' });
              document.getElementById('pool-search')?.focus();
            }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" focusable="false">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        )}
      </div>
      <label className="los-field">
        Sort
        <select
          aria-label="Sort unranked cards"
          aria-controls={controls}
          value={state.sort}
          onChange={(e) => {
            set({ sort: e.target.value as PoolSort });
          }}
        >
          {SORTS.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      <label className="los-field">
        Rarity
        <select
          aria-label="Filter by rarity"
          aria-controls={controls}
          value={state.rarity ?? 'all'}
          onChange={(e) => {
            const v = e.target.value;
            set({ rarity: v === 'all' ? null : (v as PoolRarityFilter) });
          }}
        >
          <option value="all">All</option>
          {RARITY_FILTERS.map((r) => (
            <option key={r.id} value={r.id}>
              {r.label}
            </option>
          ))}
        </select>
      </label>
      <GenderSwitch
        value={state.gender}
        controls={controls}
        onChange={(gender) => {
          set({ gender });
        }}
      />
      {canGroup && (
        <label className="los-toggle">
          <input
            type="checkbox"
            checked={state.group === 'champion'}
            onChange={(e) => {
              set({ group: e.target.checked ? 'champion' : 'none' });
            }}
          />
          Group by champion
        </label>
      )}
    </>
  );
}
