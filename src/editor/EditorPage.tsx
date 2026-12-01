import { useMemo } from 'react';
import { Navigate, useLocation } from 'react-router';
import { type DecodedScope, decodeScope, selectPath } from '../app/scopeUrl.ts';
import { CatalogGate, CatalogProblem } from '../data/CatalogGate.tsx';
import { type Catalog, draftKey } from '../domain/index.ts';
import { EditorSkeleton } from '../pages/skeletons.tsx';
import type { ModeInfo } from '../home/modes.ts';
import { Editor } from './Editor.tsx';

/**
 * `/edit/:mode/:scope?` (T08, T09). Le périmètre de l'URL est décodé une fois le catalogue chargé :
 * écriture non canonique → redirection vers l'URL canonique ; périmètre inconnu → message et retour au sélecteur.
 */
export default function EditorPage({ mode, scope }: { mode: ModeInfo; scope: string | undefined }) {
  return (
    <CatalogGate mode={mode.id} fallback={<EditorSkeleton mode={mode} />} errorTitle="The tier list could not open">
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
