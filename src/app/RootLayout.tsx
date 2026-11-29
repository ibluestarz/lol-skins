import { useEffect, useRef } from 'react';
import { Outlet, ScrollRestoration, useLocation, useMatches, useParams } from 'react-router';
import { Footer } from '../components/Footer.tsx';
import { Header } from '../components/Header.tsx';
import { useAnnounce } from '../feedback/context.ts';
import { resolveEditRoute, resolveSelectRoute } from './modeRoutes.ts';
import { isRouteHandle } from './routeHandle.ts';

/**
 * Coquille commune (maquette : .los > .los-shell) : barre, <main>, pied de page légal. Elle n'est jamais remontée entre deux pages,
 * donc la bascule de thème garde son état et son focus.
 * À chaque navigation (pas au premier chargement), le focus va sur <main> et le titre est annoncé.
 */
export function RootLayout() {
  const matches = useMatches();
  const { mode, scope } = useParams();
  const { pathname } = useLocation();
  const announce = useAnnounce();
  const mainRef = useRef<HTMLElement>(null);
  const firstRender = useRef(true);

  const handle = matches.map((m) => m.handle).findLast(isRouteHandle);
  const variant = handle?.header ?? 'plain';
  const editRoute = variant === 'editor' ? resolveEditRoute(mode, scope) : undefined;
  const current =
    variant === 'selector'
      ? resolveSelectRoute(mode)?.title
      : editRoute?.kind === 'ok'
        ? editRoute.mode.title
        : handle?.crumb;

  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    mainRef.current?.focus({ preventScroll: true });
    announce(document.title);
  }, [pathname, announce]);

  return (
    <div className="los">
      <div className="los-shell">
        <Header variant={variant} current={current} />
        <main id="main" ref={mainRef} tabIndex={-1} style={{ flex: 1, minWidth: 0 }}>
          <Outlet />
        </main>
        <Footer />
      </div>
      <ScrollRestoration />
    </div>
  );
}
