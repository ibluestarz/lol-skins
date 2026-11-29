import { createBrowserRouter } from 'react-router';
import { AboutPage } from '../pages/AboutPage.tsx';
import { HomePage } from '../pages/HomePage.tsx';
import { EditRoute, SelectRoute } from '../pages/ModeRoutes.tsx';
import { NotFoundPage } from '../pages/NotFoundPage.tsx';
import { RootLayout } from './RootLayout.tsx';
import type { RouteHandle } from './routeHandle.ts';

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    errorElement: <NotFoundPage standalone />,
    children: [
      { index: true, element: <HomePage />, handle: { header: 'home' } satisfies RouteHandle },
      { path: 'select/:mode', element: <SelectRoute />, handle: { header: 'selector' } satisfies RouteHandle },
      { path: 'edit/:mode/:scope?', element: <EditRoute />, handle: { header: 'editor' } satisfies RouteHandle },
      { path: 'about', element: <AboutPage />, handle: { header: 'plain', crumb: 'About' } satisfies RouteHandle },
      { path: '*', element: <NotFoundPage />, handle: { header: 'plain' } satisfies RouteHandle },
    ],
  },
]);
