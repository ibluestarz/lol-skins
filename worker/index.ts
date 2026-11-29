// T15 — Worker des pages HTML : sert l'application monopage comme avant, mais avec un statut HTTP 404 pour une
// adresse inconnue (même page « Page not found », rendue par l'application). Les fichiers statiques (assets,
// catalogue, favicon, riot.txt, robots.txt, sitemap.xml) ne passent pas par ce script (`run_worker_first` dans
// wrangler.jsonc) : ils sont servis directement, avec leurs en-têtes `_headers`.
import { isKnownRoute } from '../src/app/knownRoute.ts';

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const response = await env.ASSETS.fetch(request);
    const html = (response.headers.get('content-type') ?? '').includes('text/html');
    if (response.status !== 200 || !html || isKnownRoute(new URL(request.url).pathname)) return response;
    return new Response(response.body, { status: 404, statusText: 'Not Found', headers: response.headers });
  },
};
