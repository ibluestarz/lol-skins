import { describe, expect, it } from 'vitest';
import { THEME_COLOR, THEME_STORAGE_KEY, isTheme, otherTheme, resolveTheme } from './resolve.ts';
import { readFileSync } from 'node:fs';

describe('resolveTheme', () => {
  it('prefers the stored choice over the system', () => {
    expect(resolveTheme('dark', true)).toBe('dark');
    expect(resolveTheme('light', false)).toBe('light');
  });

  it('falls back to the system preference', () => {
    expect(resolveTheme(null, true)).toBe('light');
    expect(resolveTheme(null, false)).toBe('dark');
  });

  it('ignores invalid stored values', () => {
    for (const bad of ['', 'Dark', 'system', '{"theme":"light"}', 1, undefined]) {
      expect(resolveTheme(bad, true)).toBe('light');
      expect(resolveTheme(bad, false)).toBe('dark');
    }
  });

  it('defaults to dark when the system preference is unknown', () => {
    expect(resolveTheme(null, null)).toBe('dark');
  });

  it('narrows and flips themes', () => {
    expect(isTheme('light')).toBe(true);
    expect(isTheme('auto')).toBe(false);
    expect(otherTheme('dark')).toBe('light');
    expect(otherTheme('light')).toBe('dark');
  });
});

// Le script inline d'index.html ne peut pas importer ce module : on vérifie qu'il reprend les mêmes constantes.
describe('index.html boot script', () => {
  const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
  const script = /<script>([\s\S]*?)<\/script>/.exec(html)?.[1] ?? '';

  it('runs before any stylesheet or module', () => {
    expect(script).not.toBe('');
    expect(html.indexOf('<script>')).toBeLessThan(html.indexOf('type="module"'));
  });

  it('uses the same storage key and colours', () => {
    expect(script).toContain(`'${THEME_STORAGE_KEY}'`);
    expect(script).toContain(`'${THEME_COLOR.dark}'`);
    expect(script).toContain(`'${THEME_COLOR.light}'`);
    expect(script).toContain('(prefers-color-scheme: light)');
  });
});
