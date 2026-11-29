import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isKnownRoute } from './knownRoute.ts';

describe('isKnownRoute (T15 : vrai 404)', () => {
  it('accepts every page the router renders', () => {
    for (const p of ['/', '/about', '/about/', '/select/lines', '/select/single', '/select/multi', '/select/rarity', '/edit/full', '/edit/best',
      '/edit/lines', '/edit/multi/Fizz+Swain', '/edit/single/Fizz', '/edit/rarity/mythic', '/edit/multi/Swain+Nobody']) {
      expect(isKnownRoute(p), p).toBe(true);
    }
  });
  it('rejects unknown addresses, unknown modes and extra segments', () => {
    for (const p of ['/nope', '/about/team', '/select', '/select/full', '/select/best', '/select/nope', '/edit', '/edit/nope',
      '/edit/full/extra', '/edit/best/extra', '/edit/lines/a/b', '//', '/edit//x', '/index.htm']) {
      expect(isKnownRoute(p), p).toBe(false);
    }
  });
});

describe('public/sitemap.xml and robots.txt (T15)', () => {
  const read = (f: string) => readFileSync(new URL(`../../public/${f}`, import.meta.url), 'utf8');
  it('lists only real pages of the production site', () => {
    const urls = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1] as string));
    expect(urls.length).toBeGreaterThanOrEqual(8);
    for (const u of urls) {
      expect(u.origin).toBe('https://lol-skins.bluestarz.workers.dev');
      expect(isKnownRoute(u.pathname), u.pathname).toBe(true);
    }
  });
  it('keeps crawling allowed (so noindex is seen) and does not advertise the sitemap before Riot approval', () => {
    const robots = read('robots.txt');
    expect(robots).toMatch(/^User-agent: \*$/m);
    expect(robots).toMatch(/^Allow: \/$/m);
    expect(robots).not.toMatch(/^Disallow:/m);
    expect(robots).not.toMatch(/^Sitemap:/m);
    expect(read('_headers')).toMatch(/X-Robots-Tag: noindex, nofollow/);
  });
});
