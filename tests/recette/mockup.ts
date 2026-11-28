// T13 — Dépaquetage des vues du canvas `design/claude/LEAGUE OF SKINS.html` (bundle autonome : un manifeste
// `__bundler/manifest` de fichiers base64 + gzip, et un gabarit qui les place dans des iframes titrées).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';

const BUNDLE = new URL('../../design/claude/LEAGUE OF SKINS.html', import.meta.url);

function block(html: string, type: string): string {
  const match = new RegExp(`<script type="__bundler/${type}">([\\s\\S]*?)</script>`).exec(html);
  if (!match?.[1]) throw new Error(`bundle: no ${type} block`);
  return match[1];
}

export interface MockupView {
  readonly index: number;
  readonly title: string;
  readonly width: number;
  readonly height: number;
  readonly file: string;
}

/** Écrit chaque vue dans `dir` (`NN.html`) et rend la liste, dans l'ordre du canvas (0 = prototype). */
export function unpackMockup(dir: string): MockupView[] {
  const html = readFileSync(BUNDLE, 'utf8');
  const manifest = JSON.parse(block(html, 'manifest')) as Record<string, { data: string; compressed?: boolean }>;
  const template = JSON.parse(block(html, 'template')) as string;
  mkdirSync(dir, { recursive: true });
  const boards = [...template.matchAll(/<h2>(.*?)<\/h2><iframe src="about:blank#([0-9a-f-]+)"[^>]*width="(\d+)" height="(\d+)"/g)];
  return boards.map(([, title = '', id = '', width = '0', height = '0'], index) => {
    const entry = manifest[id];
    if (!entry) throw new Error(`bundle: no file ${id}`);
    const raw = Buffer.from(entry.data, 'base64');
    const file = join(dir, `${String(index).padStart(2, '0')}.html`);
    writeFileSync(file, entry.compressed ? gunzipSync(raw) : raw);
    return { index, title, width: Number(width), height: Number(height), file };
  });
}
