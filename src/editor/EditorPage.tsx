import { useMemo } from 'react';
import { Navigate, useLocation } from 'react-router';
import { type DecodedScope, decodeScope, selectPath } from '../app/scopeUrl.ts';
import { CatalogGate, CatalogProblem } from '../data/CatalogGate.tsx';
import { type Catalog, draftKey } from '../domain/index.ts';
import type { ModeInfo } from '../home/modes.ts';
import { Editor } from './Editor.tsx';
import './EditorPage.css';

/**
 * `/edit/:mode/:scope?` (T08, T09). Le périmètre de l'URL est décodé une fois le catalogue chargé :
 * écriture non canonique → redirection vers l'URL canonique ; périmètre inconnu → message et retour au sélecteur.
 */
export default function EditorPage({ mode, scope }: { mode: ModeInfo; scope: string | undefined }) {
  return (
    <CatalogGate fallback={<EditorSkeleton title={mode.title} />} errorTitle="The tier list could not open">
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

/** Squelette : la même géométrie que l'éditeur, sans saut à l'arrivée du catalogue. */
function EditorSkeleton({ title }: { title: string }) {
  return (
    <div className="editor editor--loading" aria-busy="true">
      <header className="editor__head">
        <div className="editor__heading">
          <p className="editor__eyebrow">Tier list</p>
          <h1 className="editor__title">{title}</h1>
          <p className="editor__meta" role="status">
            Loading the skin catalog…
          </p>
        </div>
      </header>
      <ol className="board__tiers" aria-hidden="true">
        {['S', 'A', 'B', 'C', 'D'].map((label, i) => (
          <li key={label} className="tier tier--skeleton" style={{ '--i': i }}>
            <div className="tier__label">
              <span className="tier__name">{label}</span>
            </div>
            <div className="tier__cards" />
            <span className="tier__menu" />
          </li>
        ))}
      </ol>
    </div>
  );
}
