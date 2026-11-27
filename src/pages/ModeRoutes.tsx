import { lazy, Suspense } from 'react';
import { Navigate, useParams } from 'react-router';
import { resolveEditRoute, resolveSelectRoute } from '../app/modeRoutes.ts';
import { useDocumentTitle } from '../app/useDocumentTitle.ts';
import type { ModeInfo } from '../home/modes.ts';
import { ModePage } from './ModePage.tsx';
import { NotFoundPage } from './NotFoundPage.tsx';

/** L'éditeur (dnd-kit, catalogue) est chargé à la demande : l'accueil reste léger. */
const EditorPage = lazy(() => import('../editor/EditorPage.tsx'));

/** `/select/:mode`. */
export function SelectRoute() {
  const mode = resolveSelectRoute(useParams().mode);
  return mode ? <ModePage mode={mode} stage="select" /> : <NotFoundPage />;
}

/** `/edit/:mode/:scope?`. */
export function EditRoute() {
  const { mode, scope } = useParams();
  const route = resolveEditRoute(mode, scope);
  switch (route.kind) {
    case 'ok':
      // T08 : Full et Best (sans périmètre). Les modes à périmètre gardent la page d'attente jusqu'à T09.
      return route.mode.entry === 'edit' ? (
        <EditorRoute mode={route.mode} />
      ) : (
        <ModePage mode={route.mode} stage="edit" />
      );
    case 'select-first':
      return <Navigate to={`/select/${route.mode.id}`} replace />;
    case 'not-found':
      return <NotFoundPage />;
  }
}

/**
 * Le titre est posé ici, hors du module chargé à la demande : le layout l'annonce dès la navigation,
 * sans attendre le chargement de l'éditeur.
 */
function EditorRoute({ mode }: { mode: ModeInfo }) {
  useDocumentTitle(mode.title);
  return (
    <Suspense fallback={null}>
      <EditorPage mode={mode} />
    </Suspense>
  );
}
