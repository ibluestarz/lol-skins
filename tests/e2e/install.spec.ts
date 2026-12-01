// Installation comme application (Android : « Installer l'application », iPhone : « Sur l'écran d'accueil »).
import { expect, test } from './support/index.ts';

/** Largeur et hauteur lues dans l'en-tête IHDR d'un PNG. */
const pngSize = (buf: Buffer) => ({ width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) });

test('the site is installable: web app manifest with standalone display and 192/512/maskable PNG icons', async ({ page, request }, info) => {
  test.skip(info.project.name !== 'desktop-1440', 'static files: one project is enough');
  await page.goto('/');
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest');
  await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', '/apple-touch-icon.png');

  // Logo (T20) : l'onglet et la barre montrent le même dessin.
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', '/favicon.svg?v=2');
  const favicon = await (await request.get('/favicon.svg?v=2')).text();
  const paths = await page.locator('.los-brand svg path').evaluateAll((els) => els.map((el) => el.getAttribute('d') ?? ''));
  expect(paths).toHaveLength(2);
  for (const d of paths) expect(favicon).toContain(`d="${d}"`);

  const res = await request.get('/manifest.webmanifest');
  expect(res.ok()).toBe(true);
  const m = (await res.json()) as { name: string; short_name: string; start_url: string; display: string; icons: { src: string; sizes: string; purpose: string }[] };
  expect(m).toMatchObject({ name: 'League of Skins', start_url: '/', display: 'standalone' });
  expect(m.short_name.length).toBeGreaterThan(0);

  const icons = [...m.icons, { src: '/apple-touch-icon.png', sizes: '180x180', purpose: 'any' }];
  for (const icon of icons) {
    const r = await request.get(icon.src);
    expect(r.ok(), icon.src).toBe(true);
    const [w, h] = icon.sizes.split('x').map(Number);
    expect(pngSize(await r.body()), icon.src).toEqual({ width: w, height: h });
  }
  expect(m.icons.map((i) => `${i.sizes}:${i.purpose}`)).toEqual(expect.arrayContaining(['192x192:any', '512x512:any', '512x512:maskable']));
});
