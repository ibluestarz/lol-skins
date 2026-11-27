import { Navigate, useParams } from 'react-router';
import { resolveEditRoute, resolveSelectRoute } from '../app/modeRoutes.ts';
import { ModePage } from './ModePage.tsx';
import { NotFoundPage } from './NotFoundPage.tsx';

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
      return <ModePage mode={route.mode} stage="edit" />;
    case 'select-first':
      return <Navigate to={`/select/${route.mode.id}`} replace />;
    case 'not-found':
      return <NotFoundPage />;
  }
}
