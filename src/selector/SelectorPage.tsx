import { type SyntheticEvent, useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { editPath, readScopeParam, scopeSegment } from '../app/scopeUrl.ts';
import { imageUrl } from '../catalog/images.ts';
import { RARITIES } from '../catalog/schema.ts';
import { CatalogGate } from '../data/CatalogGate.tsx';
import { type Catalog, draftKey, parseDraftKey, scopeStats, tryCanonicalize } from '../domain/index.ts';
import { initials } from '../editor/cardText.ts';
import { lastScopeOf, useDraftKeys } from '../editor/draftStore.ts';
import { RarityIcon } from '../editor/RarityIcon.tsx';
import type { ModeInfo } from '../home/modes.ts';
import {
  familiesOfDrafts,
  filterRows,
  initialPick,
  isSelectorMode,
  previewOf,
  resolvePick,
  type SelectorId,
  type SelectorMode,
  type SelectorRow,
  selectorRows,
  toggle,
} from './selectorModel.ts';

/** Textes de chaque sélecteur (maquette : Skin Lines / Skin Rarity / Selected Champions selector). */
const COPY: Record<SelectorMode, { lead: string; searchLabel: string; placeholder: string; listLabel: string; nouns: string; note?: string }> = {
  lines: {
    lead: 'Tick one or more skin lines. Their skins are merged into one tier list, without duplicates.',
    searchLabel: 'Find a skin line',
    placeholder: 'Search skin lines',
    listLabel: 'Skin lines',
    nouns: 'skin lines',
    note: 'Skin lines covering 6 or more different champions are listed, plus K/DA. Counts cover the whole catalog, base skins and chromas excluded. Seasons and sub-lines are merged.',
  },
  single: {
    lead: 'Choose one champion to rank all of their skins, base skin included.',
    searchLabel: 'Find a champion',
    placeholder: 'Search champions',
    listLabel: 'Champions',
    nouns: 'champions',
  },
  multi: {
    lead: 'Tick the champions you want. All their skins go into one tier list; add or remove champions later.',
    searchLabel: 'Find champions',
    placeholder: 'Search champions',
    listLabel: 'Champions',
    nouns: 'champions',
  },
  rarity: {
    lead: 'Tick one or more rarities, for example Mythic, to rank every skin of that rarity. Base skins are not included.',
    searchLabel: 'Find a rarity',
    placeholder: 'Search rarities',
    listLabel: 'Rarities',
    nouns: 'rarities',
    note: 'Rarity comes from the game client data. Skins without a rarity tier are listed as Standard. Base skins are not included; use Single or Selected Champions to rank them.',
  },
};

const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;

/** « skins across 2 skin lines », « skins from 2 champions » (maquette : .los-count). */
function countLabel(mode: SelectorMode, cards: number, picked: number): string {
  let label = cards === 1 ? ' skin' : ' skins';
  if (!picked) return label;
  if (mode === 'lines') label += ` across ${plural(picked, 'skin line')}`;
  if (mode === 'multi') label += ` from ${plural(picked, 'champion')}`;
  if (mode === 'rarity') label += ` across ${plural(picked, 'rarity', 'rarities')}`;
  return label;
}

const PREVIEW_SIZE = 16;

/** `/select/:mode` (T09) : sélecteur de périmètre, catalogue chargé à la demande. */
export default function SelectorPage({ mode }: { mode: ModeInfo }) {
  if (!isSelectorMode(mode.id)) return null;
  const m = mode.id;
  return (
    <CatalogGate fallback={<SelectorSkeleton mode={mode} />} errorTitle="The selector could not open">
      {(catalog) => <Selector catalog={catalog} mode={mode} selectorMode={m} />}
    </CatalogGate>
  );
}

/**
 * Sans `?scope=`, le sélecteur reprend le dernier périmètre ouvert dans ce mode (T11) : le CTA affiche alors
 * « Open tier list » et l'on retrouve son brouillon. Un périmètre devenu inconnu est ignoré.
 */
function lastSegment(catalog: Catalog, mode: SelectorMode): string | undefined {
  const key = lastScopeOf(mode);
  const parsed = key === undefined ? null : parseDraftKey(key);
  if (!parsed) return undefined;
  const result = tryCanonicalize(catalog, parsed.mode, parsed.scope);
  return result.ok ? scopeSegment(catalog, result.value) : undefined;
}

function Selector({ catalog, mode, selectorMode: m }: { catalog: Catalog; mode: ModeInfo; selectorMode: SelectorMode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const copy = COPY[m];
  const uid = useId();
  const [picked, setPicked] = useState<SelectorId[]>(() => initialPick(catalog, m, readScopeParam(location.search) ?? lastSegment(catalog, m)));
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [refused, setRefused] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const draftKeys = useDraftKeys();

  // Familles proposées : au-dessus du seuil, plus celles des brouillons existants et du périmètre reçu (T01 D10).
  const extraFamilies = useMemo(
    () => (m === 'lines' ? [...familiesOfDrafts(draftKeys), ...picked.map(String)] : []),
    [m, draftKeys, picked],
  );
  const rows = selectorRows(catalog, m, extraFamilies);
  const shownRows = filterRows(rows, deferredQuery);
  const rowById = new Map<SelectorId, SelectorRow>(rows.map((r) => [r.id, r]));

  const result = useMemo(() => (picked.length ? resolvePick(catalog, m, picked) : null), [catalog, m, picked]);
  const selection = result?.ok ? result.selection : null;
  const stats = useMemo(() => (selection ? scopeStats(catalog, selection) : null), [catalog, selection]);
  const preview = useMemo(() => (selection ? previewOf(catalog, selection, PREVIEW_SIZE) : []), [catalog, selection]);
  const exists = selection ? draftKeys.includes(draftKey(selection)) : false;
  const segment = selection ? scopeSegment(catalog, selection) : undefined;
  const families = useMemo(() => new Map(catalog.families.map((f) => [f.id, f.name])), [catalog]);

  // La sélection suit l'URL (`?scope=`), sans entrée d'historique ni défilement : rechargement et retour la retrouvent.
  useEffect(() => {
    const search = segment ? `?scope=${segment}` : '';
    if (search === location.search) return;
    void navigate({ pathname: location.pathname, search }, { replace: true, preventScrollReset: true });
  }, [segment, location.pathname, location.search, navigate]);

  const toggleId = (id: SelectorId) => {
    setRefused(false);
    setPicked((p) => toggle(m, p, id));
  };

  const removeId = (id: SelectorId) => {
    setRefused(false);
    setPicked((p) => p.filter((x) => x !== id));
  };

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selection) {
      setRefused(true);
      return;
    }
    void navigate(editPath(catalog, selection));
  };

  const pickedRows = picked.map((id) => rowById.get(id)).filter((r): r is SelectorRow => r !== undefined);
  // Raretés : pastilles dans l'ordre d'affichage (Transcendent → Standard), pas dans l'ordre des clics.
  if (m === 'rarity') pickedRows.sort((a, b) => rows.indexOf(a) - rows.indexOf(b));
  const multiAsSingle = m === 'multi' && selection?.mode === 'single';
  const inputType = m === 'single' ? 'radio' : 'checkbox';
  const sourceMissing = m === 'lines' && rows.length === 0;
  const cards = stats?.cards ?? 0;
  const searchId = `${uid}-q`;
  const titleId = `${uid}-title`;
  const scopeIds = selection ? (selection.scope as readonly (string | number)[]) : [];

  /** Badge d'une vignette : les gammes cochées du skin (Skin Lines), sa rareté (Skin Rarity). */
  const badgeOf = (familyIds: readonly string[], rarityLabel: string | null): string | null => {
    if (m === 'lines') {
      const names = familyIds.filter((f) => scopeIds.includes(f)).map((f) => families.get(f) ?? f);
      return names.length ? names.join(' · ') : null;
    }
    return m === 'rarity' ? rarityLabel : null;
  };

  return (
    <section className="los-page" aria-labelledby={titleId}>
      <Link to="/" className="los-back">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
          <path d="M15 5l-7 7 7 7" />
        </svg>
        All tier lists
      </Link>
      <h1 className="los-h2" id={titleId}>
        {mode.title}
      </h1>
      <p className="los-lede">{copy.lead}</p>

      <form className="los-select-grid" onSubmit={submit} noValidate>
        <div className="los-panel">
          <label className="los-label" htmlFor={searchId}>
            {copy.searchLabel}
          </label>
          <div className="los-search">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" focusable="false">
              <circle cx="11" cy="11" r="6.5" />
              <path d="M16 16l4.5 4.5" />
            </svg>
            <input
              ref={searchRef}
              id={searchId}
              type="search"
              placeholder={copy.placeholder}
              aria-controls="selector-options"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
              }}
              onKeyDown={(e) => {
                // Entrée dans la recherche ne crée pas la liste : elle reste un champ de filtre.
                if (e.key === 'Enter') e.preventDefault();
                if (e.key === 'Escape' && query) {
                  e.preventDefault();
                  setQuery('');
                }
              }}
            />
            {query && (
              <button
                type="button"
                className="los-clear"
                aria-label="Clear search"
                onClick={() => {
                  setQuery('');
                  searchRef.current?.focus();
                }}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" focusable="false">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            )}
          </div>
          {/* Compteur pour les lecteurs d'écran : la liste filtrée n'a pas d'autre retour audible. */}
          <p className="los-sr" role="status">
            {deferredQuery.trim() ? `${shownRows.length} of ${rows.length} ${copy.nouns}` : `${rows.length} ${copy.nouns}`}
          </p>
          {sourceMissing ? (
            <div className="los-banner" role="alert">
              <span>
                Skin line source unavailable for this patch. Every skin is still in <Link to="/edit/full">Full Collection</Link>. Other tier lists are not affected.
              </span>
            </div>
          ) : (
            <ul id="selector-options" className="los-optlist" aria-label={copy.listLabel}>
              {shownRows.map((row) => {
                const on = picked.includes(row.id);
                return (
                  <li key={row.id}>
                    <label className={on ? 'los-opt is-on' : 'los-opt'}>
                      <input
                        type={inputType}
                        name={`${uid}-sel`}
                        value={String(row.id)}
                        checked={on}
                        onChange={() => {
                          toggleId(row.id);
                        }}
                      />
                      {row.rarity && <RarityIcon rarity={row.rarity} className="los-ri-md" />}
                      <span className="los-opt-name" translate={row.rarity ? undefined : 'no'}>
                        {row.label}
                      </span>
                      <span className="los-opt-count">
                        {row.meta}
                        {row.belowThreshold && ' · below 6 champions'}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          {!sourceMissing && shownRows.length === 0 && <p className="los-note">No matching results.</p>}
          {copy.note && <p className="los-note">{copy.note}</p>}
        </div>

        <div className="los-panel">
          <h2 className="los-h3">Your selection</h2>
          <div className="los-chips" role="list" aria-label="Selected">
            {pickedRows.map((row) => (
              <span key={row.id} role="listitem" style={{ display: 'inline-flex' }}>
                <button
                  type="button"
                  className="los-chip"
                  aria-label={`Remove ${row.label}`}
                  onClick={() => {
                    removeId(row.id);
                  }}
                >
                  <span translate={m === 'rarity' ? undefined : 'no'}>{row.label}</span>
                  <span className="los-chip-x" aria-hidden="true">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" focusable="false">
                      <path d="M6 6l12 12M18 6L6 18" />
                    </svg>
                  </span>
                </button>
              </span>
            ))}
          </div>
          {pickedRows.length === 0 && <p className="los-note">Nothing selected yet.</p>}
          <p className="los-count" aria-live="polite" aria-atomic="true">
            <strong>{cards.toLocaleString('en')}</strong>
            {countLabel(m, cards, selection ? selection.scope.length : 0)}
          </p>
          {multiAsSingle && <p className="los-note">One champion opens a Single Champion list. Add another to compare.</p>}
          {preview.length > 0 && (
            <div className="los-mini-grid" aria-hidden="true">
              {preview.map((card) => {
                const badge = badgeOf(card.skin.familyIds, card.skin.isBase ? null : (card.skin.rarityId ? rarityName(card.skin.rarityId) : null));
                return (
                  <div key={card.key} className="los-mini">
                    <span className="los-mini-art">
                      <MiniArt src={imageUrl(card.champion, card.skin, 'loading')} mono={initials(card.champion.name)} />
                      {badge && <span className="los-badge">{badge}</span>}
                    </span>
                    <span className="los-mini-name" translate="no">
                      {card.skin.isBase ? `${card.champion.name} (base)` : card.skin.name}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
          {cards > PREVIEW_SIZE && <p className="los-note">+ {(cards - PREVIEW_SIZE).toLocaleString('en')} more in this selection</p>}
          <div className="los-cta-row">
            <button type="submit" className="los-btn los-btn-primary" aria-disabled={selection ? undefined : true} aria-describedby={`${uid}-cta`}>
              {exists ? 'Open tier list' : 'Create tier list'}
            </button>
            <span id={`${uid}-cta`} className="los-muted" data-refused={refused || undefined}>
              {selection ? (exists ? 'This selection already has a draft.' : 'A new draft will be created.') : 'Select at least one to continue.'}
            </span>
          </div>
          <p className="los-note">
            Each selection keeps its own draft, whatever order you tick things in. The first time you switch to a neighbouring selection, your tiers and the placements both selections share are carried over.
          </p>
        </div>
      </form>
    </section>
  );
}

const RARITY_NAMES = new Map<string, string>(RARITIES.map((r) => [r.id, r.label]));
const rarityName = (id: string): string => RARITY_NAMES.get(id) ?? id;

/** Vignette d'aperçu : loading screen recadré, initiales si l'image manque. */
function MiniArt({ src, mono }: { src: string; mono: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span className="los-ph">
        <span className="los-ph-mono" style={{ fontSize: 18 }}>
          {mono}
        </span>
      </span>
    );
  }
  return (
    <img
      className="los-img"
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      style={{ objectPosition: '50% 15%' }}
      onError={() => {
        setFailed(true);
      }}
    />
  );
}

/** Squelette pendant le chargement du catalogue : même en-tête et mêmes panneaux, sans saut à l'arrivée. */
function SelectorSkeleton({ mode }: { mode: ModeInfo }) {
  return (
    <section className="los-page" aria-busy="true" aria-labelledby="selector-loading-title">
      <Link to="/" className="los-back">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
          <path d="M15 5l-7 7 7 7" />
        </svg>
        All tier lists
      </Link>
      <h1 className="los-h2" id="selector-loading-title">
        {mode.title}
      </h1>
      <p className="los-lede" role="status">
        Loading the skin catalog…
      </p>
      <div className="los-select-grid" aria-hidden="true">
        <div className="los-panel" style={{ minHeight: 480 }} />
        <div className="los-panel" style={{ minHeight: 480 }} />
      </div>
    </section>
  );
}
