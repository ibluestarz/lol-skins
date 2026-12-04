import { type ReactNode, useId } from 'react';
import type { ChampionGender } from '../catalog/genders.ts';
import { CURRENT_ITEM_MODES, ITEM_MODE_LABELS, ITEM_MODES, type ItemMode } from '../catalog/itemModes.ts';
import { RARITIES } from '../catalog/schema.ts';
import { Select, type SelectOption } from '../components/Select.tsx';
import { collectibleTypeOf, type ItemPeriod, type ModeId, type PoolRarityFilter, type PoolSort } from '../domain/index.ts';
import type { PoolState } from './poolState.ts';
import { RarityIcon } from './RarityIcon.tsx';

/** Tris de la réserve (maquette : liste « Sort »). */
const SORTS: readonly { readonly id: PoolSort; readonly label: string; readonly wide?: boolean }[] = [
  { id: 'az', label: 'A → Z' },
  { id: 'za', label: 'Z → A' },
  { id: 'skins', label: 'Most skins' },
  { id: 'skin', label: 'Skin name' },
  { id: 'rarity', label: 'Rarity' },
  { id: 'newest', label: 'Release date: newest first', wide: true },
  { id: 'oldest', label: 'Release date: oldest first', wide: true },
];

/** Emotes et icônes (T20) : la source donne l'ajout aux fichiers du jeu, pas la sortie. */
const ITEM_SORT_LABELS: Partial<Record<PoolSort, string>> = { newest: 'Date added: newest first', oldest: 'Date added: oldest first' };

/** Filtre de rareté (maquette : liste « Rarity » : All, les raretés, puis les bases), avec la gemme de chaque rareté. */
const RARITY_OPTIONS: readonly SelectOption<PoolRarityFilter | 'all'>[] = [
  { value: 'all', label: 'All' },
  ...RARITIES.map((r) => ({ value: r.id, label: r.label, icon: <RarityIcon rarity={r.id} className="los-select-gem" /> })),
  { value: 'base', label: 'Base skins', icon: <RarityIcon rarity={null} base className="los-select-gem" /> },
];

/** Emotes et icônes : pas de skins de base (T19). */
const ITEM_RARITY_OPTIONS = RARITY_OPTIONS.filter((o) => o.value !== 'base');

const PLACEHOLDER: Partial<Record<ModeId, string>> = { best: 'Search champions or skins', emotes: 'Search emotes', icons: 'Search summoner icons', items: 'Search items' };

/** Mode Items (T22) : modes du client actuel d'abord, puis les anciens, marqués « retired ». */
const ITEM_MODE_OPTIONS: readonly SelectOption<ItemMode | 'all'>[] = [
  { value: 'all', label: 'All modes' },
  ...ITEM_MODES.map((m) => {
    const current = CURRENT_ITEM_MODES.includes(m);
    return { value: m, label: current ? ITEM_MODE_LABELS[m] : `${ITEM_MODE_LABELS[m]} (retired)`, wide: !current || m === 'sr' };
  }),
];
const PERIOD_OPTIONS: readonly SelectOption<ItemPeriod>[] = [
  { value: 'all', label: 'All' },
  { value: 'now', label: 'This patch' },
  { value: 'deleted', label: 'Deleted' },
];

/** Interrupteur à trois positions (demande du 29/11) : gauche Female, milieu Both, droite Male ; icônes (♀, mixte, ♂). */
const GENDERS: readonly { readonly id: ChampionGender | null; readonly label: string; readonly key: string; readonly icon: ReactNode }[] = [
  {
    id: 'female',
    label: 'Female',
    key: 'female',
    icon: (
      <>
        <circle cx="12" cy="9" r="5" />
        <path d="M12 14v7M8.5 17.5h7" />
      </>
    ),
  },
  {
    id: null,
    label: 'Both',
    key: 'both',
    icon: (
      <>
        <circle cx="10.5" cy="12" r="4.5" />
        <path d="M13.7 8.8 19 3.5M15.2 3.5H19v3.8M10.5 16.5V22M8 19.5h5" />
      </>
    ),
  },
  {
    id: 'male',
    label: 'Male',
    key: 'male',
    icon: (
      <>
        <circle cx="10" cy="14" r="5.5" />
        <path d="M14 10 20 4M15 4h5v5" />
      </>
    ),
  },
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
          <label key={g.key} className="los-gender-opt" title={g.label}>
            <input
              type="radio"
              name={name}
              value={g.key}
              checked={g.id === value}
              onChange={() => {
                onChange(g.id);
              }}
            />
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
              {g.icon}
            </svg>
            <span className="los-sr">{g.label}</span>
          </label>
        ))}
      </span>
    </fieldset>
  );
}

interface PoolToolbarProps {
  mode: ModeId;
  /** Tris disponibles dans ce mode (`poolSorts`) : la rareté et la date seulement si une source fiable les donne. */
  sorts: readonly PoolSort[];
  state: PoolState;
  onChange: (next: PoolState) => void;
  /** Id de la zone des cartes, pour `aria-controls`. */
  controls: string;
  /** Mode Best : nombre de champions qui montrent un skin choisi, et « Reset skins » (29/11). */
  chosenSkins?: number;
  onResetSkins?: () => void;
}

/**
 * Outils de la barre de la réserve (maquette : .los-toolbar) : recherche, tri, filtre de rareté, genre du champion
 * (29/11, hors maquette : un champion sans genre connu apparaît dans les deux cas) et, hors mode
 * Best et hors tri par rareté (qui groupe déjà), « Group by champion ». Ne touche jamais les rangs.
 */
export function PoolToolbar({ mode, sorts, state, onChange, controls, chosenSkins = 0, onResetSkins }: PoolToolbarProps) {
  const set = (patch: Partial<PoolState>) => {
    onChange({ ...state, ...patch });
  };
  const items = collectibleTypeOf(mode) !== null;
  const gameItems = mode === 'items';
  const canGroup = !items && mode !== 'best' && state.sort !== 'rarity';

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
          placeholder={PLACEHOLDER[mode] ?? 'Search skins or champions'}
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
      <Select
        label="Sort"
        ariaLabel="Sort unranked cards"
        controls={controls}
        value={state.sort}
        options={SORTS.filter((o) => sorts.includes(o.id)).map((o) => ({ value: o.id, label: (items ? ITEM_SORT_LABELS[o.id] : undefined) ?? o.label, wide: o.wide ?? false }))}
        onChange={(sort) => {
          set({ sort });
        }}
      />
      {sorts.includes('rarity') && <Select
        label="Rarity"
        ariaLabel="Filter by rarity"
        controls={controls}
        value={state.rarity ?? 'all'}
        options={items ? ITEM_RARITY_OPTIONS : RARITY_OPTIONS}
        onChange={(v) => {
          set({ rarity: v === 'all' ? null : v });
        }}
      />}
      {gameItems ? (
        <>
          <Select
            label="Mode"
            ariaLabel="Filter by game mode"
            controls={controls}
            value={(state.itemMode as ItemMode | null) ?? 'all'}
            options={ITEM_MODE_OPTIONS}
            onChange={(v) => {
              set({ itemMode: v === 'all' ? null : v });
            }}
          />
          <Select
            label="Period"
            ariaLabel="Filter by period"
            controls={controls}
            value={state.period}
            options={PERIOD_OPTIONS}
            onChange={(period) => {
              set({ period });
            }}
          />
        </>
      ) : items ? (
        <label className="los-toggle">
          <input
            type="checkbox"
            checked={state.teams}
            aria-controls={controls}
            onChange={(e) => {
              set({ teams: e.target.checked });
            }}
          />
          Esports teams only
        </label>
      ) : (<GenderSwitch
        value={state.gender}
        controls={controls}
        onChange={(gender) => {
          set({ gender });
        }}
      />)}
      {mode === 'best' && onResetSkins && (
        <button
          id="pool-reset-skins"
          type="button"
          className="los-pool-action"
          aria-haspopup="dialog"
          aria-disabled={chosenSkins === 0 || undefined}
          title={chosenSkins === 0 ? 'Every champion already shows its base skin' : `Put the base skin back on ${chosenSkins} ${chosenSkins === 1 ? 'champion' : 'champions'}`}
          onClick={onResetSkins}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
            <path d="M4 12a8 8 0 1 0 2.4-5.7" />
            <path d="M4 4v4.5h4.5" />
          </svg>
          Reset skins
        </button>
      )}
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
