// T12 — Squelettes de l'éditeur et des sélecteurs : même géométrie que la page chargée, affichés dès la
// navigation (pendant le chargement du module de la route, puis du catalogue). Le pied de page ne remonte plus
// au milieu de l'écran pour redescendre ensuite (CLS mesuré par Lighthouse : 0,38 sur mobile avant T12).
// Module chargé avec l'application : aucun import lourd (ni dnd-kit, ni catalogue).

import { Link } from 'react-router';
import { EDIT, NOUN } from '../editor/scopeLabels.ts';
import { DEFAULT_TIERS } from '../domain/model.ts';
import type { ModeInfo } from '../home/modes.ts';
import { COPY } from '../selector/selectorCopy.ts';

const isScoped = (id: ModeInfo['id']): id is keyof typeof NOUN => id !== 'full' && id !== 'best';

/** Éditeur en chargement (maquette : State — loading) : en-tête, rangs vides, barre de la réserve, cartes fantômes. */
export function EditorSkeleton({ mode }: { mode: ModeInfo }) {
  const title = isScoped(mode.id) ? mode.title : `My ${mode.title}`;
  return (
    <section className="los-ed" aria-busy="true" aria-labelledby="editor-loading-title">
      <div className="los-ed-head">
        <h1 id="editor-loading-title" className="los-sr">
          {title}
        </h1>
        <input className="los-title" value={title} readOnly tabIndex={-1} aria-hidden="true" />
        <p className="los-progress" role="status">
          Loading the skin catalog…
        </p>
        <span className="los-meter" aria-hidden="true">
          <span style={{ width: '0%' }} />
        </span>
        <div className="los-tools" aria-hidden="true">
          {['Undo', 'Add tier'].map((label) => (
            <span key={label} className="los-btn" aria-disabled="true">
              <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false" />
              {label}
            </span>
          ))}
          <span className="los-btn los-btn-quiet">Reset</span>
        </div>
      </div>
      {isScoped(mode.id) && (
        <div className="los-scope" aria-hidden="true">
          <span className="los-scope-label">{NOUN[mode.id]}</span>
          <span className="los-btn los-btn-quiet">{EDIT[mode.id]}</span>
        </div>
      )}
      <ol className="los-board" aria-hidden="true">
        {DEFAULT_TIERS.map((t) => (
          <li key={t.id} className="los-tier">
            <div className="los-tier-label" style={{ background: t.color }}>
              <span>{t.label}</span>
            </div>
            <div className="los-tier-items">
              <span className="los-tier-empty">Drop cards here or use Move to…</span>
            </div>
            <span className="los-tier-menu" />
          </li>
        ))}
      </ol>
      <section className="los-pool" aria-hidden="true">
        <div className="los-toolbar">
          <div className="los-pool-title">
            <span className="los-h3">Unranked</span>
            <span className="los-count-pill">0</span>
          </div>
          <div className="los-search">
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false" />
            <input tabIndex={-1} readOnly placeholder={mode.id === 'best' ? 'Search champions or skins' : 'Search skins or champions'} />
          </div>
          <span className="los-field">
            Sort<select tabIndex={-1} disabled><option>A → Z</option></select>
          </span>
          <span className="los-field">
            Rarity<select tabIndex={-1} disabled><option>All</option></select>
          </span>
          <p className="los-result">Loading catalog…</p>
        </div>
        <div className="los-pool-body">
          <div className="los-pool-grid">
            {Array.from({ length: 10 }, (_, i) => (
              <span key={i} className="los-skel" />
            ))}
          </div>
        </div>
      </section>
    </section>
  );
}

/** Sélecteur en chargement : en-tête, panneau de recherche (liste réservée) et panneau « Your selection ». */
export function SelectorSkeleton({ mode }: { mode: ModeInfo }) {
  if (!isScoped(mode.id)) return null;
  const copy = COPY[mode.id];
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
      <p className="los-lede">{copy.lead}</p>
      <div className="los-select-grid" aria-hidden="true">
        <div className="los-panel">
          <span className="los-label">{copy.searchLabel}</span>
          <div className="los-search">
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" focusable="false" />
            <input tabIndex={-1} readOnly placeholder={copy.placeholder} />
          </div>
          {/* Hauteur de la liste chargée : 8 raretés, sinon la hauteur maximale de la liste (480 px). */}
          <ul className="los-optlist" style={{ height: mode.id === 'rarity' ? 382 : 480 }} />
          {copy.note && <p className="los-note">{copy.note}</p>}
        </div>
        <div className="los-panel">
          <h2 className="los-h3">Your selection</h2>
          <p className="los-note" role="status">
            Loading the skin catalog…
          </p>
          <p className="los-count">
            <strong>0</strong> skins
          </p>
          <div className="los-cta-row">
            <span className="los-btn los-btn-primary" aria-disabled="true">
              Create tier list
            </span>
            <span className="los-muted">Select at least one to continue.</span>
          </div>
          <p className="los-note">
            Each selection keeps its own draft, whatever order you tick things in. The first time you switch to a neighbouring selection, your tiers and the placements both selections share are carried over.
          </p>
        </div>
      </div>
    </section>
  );
}
