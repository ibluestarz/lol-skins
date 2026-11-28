import { lazy, Suspense } from 'react';
import { Navigate, useParams } from 'react-router';
import { resolveEditRoute, resolveSelectRoute } from '../app/modeRoutes.ts';
import { useDocumentTitle } from '../app/useDocumentTitle.ts';
import type { ModeInfo } from '../home/modes.ts';
import { NotFoundPage } from './NotFoundPage.tsx';
import { EditorSkeleton, SelectorSkeleton } from './skeletons.tsx';

/** L'éditeur (dnd-kit, catalogue) et les sélecteurs (catalogue) sont chargés à la demande : l'accueil reste léger. */
const EditorPage = lazy(() => import('../editor/EditorPage.tsx'));
const SelectorPage = lazy(() => import('../selector/SelectorPage.tsx'));

/** `/select/:mode` (Skin Lines, Single Champion, Selected Champions, Skin Rarity). */
export function SelectRoute() {
  const mode = resolveSelectRoute(useParams().mode);
  return mode ? <SelectorRoute mode={mode} /> : <NotFoundPage />;
}

/** `/edit/:mode/:scope?` : Full et Best sans périmètre, les autres avec leur périmètre canonique (T09). */
export function EditRoute() {
  const { mode, scope } = useParams();
  const route = resolveEditRoute(mode, scope);
  switch (route.kind) {
    case 'ok':
      return <EditorRoute mode={route.mode} scope={scope} />;
    case 'select-first':
      return <Navigate to={`/select/${route.mode.id}`} replace />;
    case 'not-found':
      return <NotFoundPage />;
  }
}

/**
 * Les titres sont posés ici, hors des modules chargés à la demande : le layout les annonce dès la
 * navigation, sans attendre le chargement.
 */
function EditorRoute({ mode, scope }: { mode: ModeInfo; scope: string | undefined }) {
  useDocumentTitle(mode.title);
  return (
    <Suspense fallback={<EditorSkeleton mode={mode} />}>
      <EditorPage mode={mode} scope={scope} />
    </Suspense>
  );
}

function SelectorRoute({ mode }: { mode: ModeInfo }) {
  useDocumentTitle(mode.title);
  return (
    <Suspense fallback={<SelectorSkeleton mode={mode} />}>
      <SelectorPage mode={mode} />
    </Suspense>
  );
}
