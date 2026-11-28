import { useMemo } from 'react';
import { Navigate, useLocation } from 'react-router';
import { type DecodedScope, decodeScope, selectPath } from '../app/scopeUrl.ts';
import { CatalogGate, CatalogProblem } from '../data/CatalogGate.tsx';
import { type Catalog, DEFAULT_TIERS, draftKey } from '../domain/index.ts';
import type { ModeInfo } from '../home/modes.ts';
import { Editor } from './Editor.tsx';

/**
 * `/edit/:mode/:scope?` (T08, T09). Le périmètre de l'URL est décodé une fois le catalogue chargé :
 * écriture non canonique → redirection vers l'URL canonique ; périmètre inconnu → message et retour au sélecteur.
 */
export default function EditorPage({ mode, scope }: { mode: ModeInfo; scope: string | undefined }) {
  return (
    <CatalogGate fallback={<EditorSkeleton title={mode.id === 'full' || mode.id === 'best' ? `My ${mode.title}` : mode.title} />} errorTitle="The tier list could not open">
      {(catalog) => <ScopedEditor catalog={catalog} mode={mode} scope={scope} />}
    </CatalogGate>
  );
}

function ScopedEditor({ catalog, mode, scope }: { catalog: Catalog; mode: ModeInfo; scope: string | undefined }) {
  const { pathname } = useLocation();
  const decoded = useMemo(() => decodeScope(catalog, mode.id, scope), [catalog, mode.id, scope]);
  if (!decoded.ok) {
    return (
      <CatalogProblem
        title="This tier list can’t be opened"
        text={describeScopeIssue(decoded.issue)}
        action={{ label: 'Choose again', to: selectPath(mode.id) }}
      />
    );
  }
  if (decoded.path !== pathname) return <Navigate to={decoded.path} replace />;
  // Une clé par brouillon : recherche, tri et filtres de la réserve repartent de zéro (ils restent temporaires).
  return <Editor key={draftKey(decoded.selection)} catalog={catalog} selection={decoded.selection} />;
}

function describeScopeIssue(issue: Extract<DecodedScope, { ok: false }>['issue']): string {
  switch (issue.code) {
    case 'unknown-ids':
      return `${issue.unknown.map(String).join(', ')} ${issue.unknown.length === 1 ? 'is' : 'are'} not in the current skin catalog.`;
    case 'single-arity':
      return 'A Single Champion list has exactly one champion.';
    default:
      return 'The link does not describe a tier list.';
  }
}

/** Squelette (maquette : State — loading) : rangs vides, barre de la réserve et cartes fantômes, sans saut à l'arrivée. */
function EditorSkeleton({ title }: { title: string }) {
  return (
    <section className="los-ed" aria-busy="true" aria-labelledby="editor-loading-title">
      <div className="los-ed-head">
        <h1 id="editor-loading-title" className="los-sr">
          {title}
        </h1>
        <span className="los-title" aria-hidden="true" style={{ display: 'inline-block' }}>
          {title}
        </span>
        <p className="los-progress" role="status">
          Loading the skin catalog…
        </p>
      </div>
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
