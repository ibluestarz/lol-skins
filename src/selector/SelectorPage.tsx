import { type SyntheticEvent, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { editPath, readScopeParam, scopeSegment } from '../app/scopeUrl.ts';
import { imageUrl } from '../catalog/images.ts';
import { CatalogGate } from '../data/CatalogGate.tsx';
import { type Catalog, draftKey, parseDraftKey, scopeStats, tryCanonicalize } from '../domain/index.ts';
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
  statsLabel,
  toggle,
} from './selectorModel.ts';
import '../ui/chip.css';
import '../ui/search-field.css';
import './Selector.css';

/** Textes propres à chaque sélecteur. */
const COPY: Record<SelectorMode, { lead: string; noun: string; nouns: string; search: string; empty: string }> = {
  lines: {
    lead: 'Pick one or more skin lines. Skins that belong to several lines appear only once.',
    noun: 'skin line',
    nouns: 'skin lines',
    search: 'Search skin lines',
    empty: 'Pick at least one skin line',
  },
  single: {
    lead: 'Pick a champion to rank every one of their skins, base skin included.',
    noun: 'champion',
    nouns: 'champions',
    search: 'Search champions',
    empty: 'Pick a champion',
  },
  multi: {
    lead: 'Pick the champions to compare. Their skins and base skins share one tier list.',
    noun: 'champion',
    nouns: 'champions',
    search: 'Search champions',
    empty: 'Pick at least one champion',
  },
  rarity: {
    lead: 'Pick one or more rarities. Base skins have no rarity and are not included.',
    noun: 'rarity',
    nouns: 'rarities',
    search: 'Search rarities',
    empty: 'Pick at least one rarity',
  },
};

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

  return (
    <div className="selector" data-mode={m}>
      <header className="selector__head">
        <p className="selector__eyebrow reveal">New tier list</p>
        <h1 className="selector__title reveal" style={{ '--i': 1 }}>
          {mode.title}
        </h1>
        <p className="selector__lead reveal" style={{ '--i': 2 }}>
          {copy.lead}
        </p>
      </header>

      {sourceMissing ? (
        <section className="selector__state selector__state--panel reveal" style={{ '--i': 3 }} role="alert">
          <p className="selector__state-title">Skin lines are unavailable right now</p>
          <p className="selector__state-text">The skin line source could not be read for this patch. Every skin is still available in Full Collection.</p>
          <div className="selector__state-actions">
            <Link to="/edit/full" className="button button--primary">
              Open Full Collection
            </Link>
            <Link to="/" className="button">
              Back to home
            </Link>
          </div>
        </section>
      ) : (
        <form className="selector__layout" onSubmit={submit} noValidate>
          <section className="selector__panel reveal" style={{ '--i': 3 }} aria-labelledby="selector-list-title">
            <h2 id="selector-list-title" className="visually-hidden">
              {copy.nouns.replace(/^./, (c) => c.toUpperCase())}
            </h2>
            {m !== 'rarity' && (
              <div className="search-field selector__search">
                <svg className="search-field__icon" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false">
                  <circle cx="8.75" cy="8.75" r="5.25" fill="none" stroke="currentColor" strokeWidth="1.8" />
                  <path d="m12.75 12.75 3.75 3.75" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
                <input
                  ref={searchRef}
                  type="search"
                  className="search-field__input"
                  aria-label={copy.search}
                  aria-controls="selector-options"
                  placeholder={m === 'lines' ? 'Star Guardian, PROJECT, KDA…' : 'Ahri, Kai’Sa, Wukong…'}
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
                    className="search-field__clear"
                    aria-label="Clear search"
                    onClick={() => {
                      setQuery('');
                      searchRef.current?.focus();
                    }}
                  >
                    <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true" focusable="false">
                      <path d="m6 6 8 8M14 6l-8 8" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
                    </svg>
                  </button>
                )}
              </div>
            )}

            <p className="selector__found" role="status">
              {deferredQuery.trim() ? `${shownRows.length} of ${rows.length} ${copy.nouns}` : `${rows.length} ${copy.nouns}`}
            </p>

            {shownRows.length === 0 ? (
              <div className="selector__state">
                <p className="selector__state-title">No {copy.noun} matches “{deferredQuery.trim()}”</p>
                <p className="selector__state-text">Check the spelling, or try part of the name.</p>
                <button
                  type="button"
                  className="button"
                  onClick={() => {
                    setQuery('');
                    searchRef.current?.focus();
                  }}
                >
                  Clear search
                </button>
              </div>
            ) : (
              <fieldset className="selector__fieldset">
                <legend className="visually-hidden">{m === 'single' ? 'Champion' : `Choose ${copy.nouns}`}</legend>
                <ul id="selector-options" className="selector__options" data-kind={m}>
                  {shownRows.map((row) => (
                    <li key={row.id}>
                      <OptionRow row={row} type={inputType} checked={picked.includes(row.id)} onToggle={toggleId} />
                    </li>
                  ))}
                </ul>
              </fieldset>
            )}
          </section>

          <aside className="selector__summary reveal" style={{ '--i': 4 }} aria-labelledby="selector-summary-title">
            <div className="selector__summary-head">
              <h2 id="selector-summary-title" className="selector__summary-title">
                Your selection
              </h2>
              {picked.length > 0 && m !== 'single' && (
                <button
                  type="button"
                  className="selector__reset"
                  onClick={() => {
                    setPicked([]);
                  }}
                >
                  Clear all
                </button>
              )}
            </div>

            {pickedRows.length > 0 ? (
              <ul className="chip-list selector__chips" aria-label="Selected">
                {pickedRows.map((row) => (
                  <li key={row.id} className="scope-chip scope-chip--enter">
                    {row.rarity && <RarityIcon rarity={row.rarity} className="scope-chip__gem" />}
                    <span className="scope-chip__label" translate={m === 'rarity' ? undefined : 'no'}>
                      {row.label}
                    </span>
                    {m !== 'single' && (
                      <button
                        type="button"
                        className="scope-chip__remove"
                        aria-label={`Remove ${row.label}`}
                        onClick={() => {
                          toggleId(row.id);
                        }}
                      >
                        <svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true" focusable="false">
                          <path d="m6 6 8 8M14 6l-8 8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                        </svg>
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="selector__nothing">Nothing selected yet.</p>
            )}

            <p className="selector__counter" role="status" aria-atomic="true">
              {stats ? (
                <span key={`${stats.cards}-${stats.champions}`} className="selector__counter-value">
                  {statsLabel(stats.cards, stats.champions)}
                </span>
              ) : (
                <span className="selector__counter-value selector__counter-value--empty">0 skins</span>
              )}
            </p>
            {multiAsSingle && <p className="selector__hint">One champion opens a Single Champion list. Add another to compare.</p>}

            {preview.length > 0 && (
              <div className="selector__preview" aria-hidden="true">
                {preview.map((card, i) => (
                  <span key={card.key} className="selector__thumb" style={{ '--i': i }}>
                    <img src={imageUrl(card.champion, card.skin, 'loading')} alt="" width={308} height={560} decoding="async" />
                  </span>
                ))}
              </div>
            )}

            <div className="selector__cta">
              <button type="submit" className="button button--primary selector__submit" aria-disabled={selection ? undefined : true} aria-describedby="selector-cta-hint">
                {exists ? 'Open tier list' : 'Create tier list'}
                <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false">
                  <path d="M4 10h11M11 5.5 15.5 10 11 14.5" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              <p id="selector-cta-hint" className="selector__cta-hint" data-refused={refused || undefined}>
                {selection ? (exists ? 'Your ranks are kept for this selection.' : 'A new tier list with every card in Unranked.') : `${copy.empty} to continue.`}
              </p>
            </div>
          </aside>
        </form>
      )}
    </div>
  );
}

interface OptionRowProps {
  row: SelectorRow;
  type: 'radio' | 'checkbox';
  checked: boolean;
  onToggle: (id: SelectorId) => void;
}

function OptionRow({ row, type, checked, onToggle }: OptionRowProps) {
  const thumb = row.champion && row.base ? imageUrl(row.champion, row.base, 'loading') : undefined;
  return (
    <label className="option" data-checked={checked || undefined}>
      <input
        type={type}
        name={type === 'radio' ? 'selector-choice' : undefined}
        className="option__input"
        value={String(row.id)}
        checked={checked}
        onChange={() => {
          onToggle(row.id);
        }}
      />
      <span className="option__control" aria-hidden="true" data-type={type}>
        <svg viewBox="0 0 16 16" width="12" height="12" focusable="false">
          <path d="M3.5 8.5 6.5 11.5 12.5 4.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      {thumb && (
        <span className="option__thumb" aria-hidden="true">
          <img src={thumb} alt="" width={308} height={560} loading="lazy" decoding="async" />
        </span>
      )}
      {/* Rare et Standard n'ont pas de gemme (design.md) : l'emplacement reste, pour aligner les libellés. */}
      {row.rarity && (
        <span className="option__gem" aria-hidden="true">
          <RarityIcon rarity={row.rarity} className="option__gem-img" />
        </span>
      )}
      <span className="option__text">
        <span className="option__label" translate={row.rarity ? undefined : 'no'}>
          {row.label}
        </span>
        <span className="option__meta">
          {row.meta}
          {row.belowThreshold && <span className="option__tag"> · below 6 champions</span>}
        </span>
      </span>
    </label>
  );
}

/** Squelette : en-tête et lignes de même géométrie, pendant le chargement du catalogue. */
function SelectorSkeleton({ mode }: { mode: ModeInfo }) {
  return (
    <div className="selector selector--loading" aria-busy="true">
      <header className="selector__head">
        <p className="selector__eyebrow">New tier list</p>
        <h1 className="selector__title">{mode.title}</h1>
        <p className="selector__lead" role="status">
          Loading the skin catalog…
        </p>
      </header>
      <div className="selector__layout" aria-hidden="true">
        <div className="selector__panel">
          <ul className="selector__options">
            {Array.from({ length: 12 }, (_, i) => (
              <li key={i} className="option option--skeleton" style={{ '--i': i }} />
            ))}
          </ul>
        </div>
        <div className="selector__summary" />
      </div>
    </div>
  );
}
