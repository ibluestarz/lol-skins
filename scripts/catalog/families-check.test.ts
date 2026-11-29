import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CatalogSchema, type Family } from '../../src/catalog/schema.ts';
import { type TargetFamilies, TargetFamiliesSchema, checkFamilies, renderFamiliesDiff } from './families-check.ts';
import { FAMILIES_DIFF_PATH, checkPublishedFamilies } from './published.ts';
import { REPO_ROOT } from './test-helpers.ts';

const fam = (id: string, name: string, championCount: number, pinned = false): Family => ({
  id, name, skinCount: championCount, championCount, pinned, listed: championCount >= 6 || pinned,
});
const target = (families: string[], documentedGaps: TargetFamilies['documentedGaps'] = []): TargetFamilies => ({
  source: 'test', receivedAt: '2026-11-27', families, documentedGaps,
});
const catalog = { version: '16.23.1', families: [fam('kda', 'K/DA', 5, true), fam('project', 'PROJECT', 28), fam('five', 'Five', 5), fam('extra', 'Extra', 9)] };

describe('checkFamilies', () => {
  it('repère une famille absente, une famille présente non proposée, et une proposée hors liste', () => {
    const r = checkFamilies(catalog, target(['K/DA', 'PROJECT', 'Five', 'Ghost']));
    expect(r.gaps.map((g) => [g.name, g.kind])).toEqual([['Five', 'unlisted'], ['Ghost', 'missing'], ['Extra', 'extra']]);
    expect(r).toMatchObject({ targets: 4, present: 3, listed: 2, ok: false });
  });

  it('un écart documenté avec sa source ne fait pas échouer, un écart documenté disparu est signalé', () => {
    const r = checkFamilies(catalog, target(['K/DA', 'PROJECT', 'Extra'], [
      { name: 'Ghost', kind: 'missing', reason: 'retirée', source: 'patch notes' },
    ]));
    expect(r.ok).toBe(true);
    expect(r.gaps).toEqual([]);
    expect(r.staleDocumented).toEqual([{ name: 'Ghost', kind: 'missing' }]);
    const r2 = checkFamilies(catalog, target(['K/DA', 'PROJECT'], [{ name: 'Extra', kind: 'extra', reason: 'r', source: 's' }]));
    expect(r2.ok).toBe(true);
    expect(renderFamiliesDiff(r2, target([]))).toContain('| Extra | proposée mais hors liste cible | 9 | 9 | r (s) |');
  });

  it('T14 : une famille au seuil hors liste (« extra ») ne bloque pas, elle est à ajouter par PR', () => {
    const r = checkFamilies(catalog, target(['K/DA', 'PROJECT']));
    expect(r.gaps.map((g) => [g.name, g.kind])).toEqual([['Extra', 'extra']]);
    expect(r).toMatchObject({ ok: true, toAdd: ['Extra'] });
    const md = renderFamiliesDiff(r, target(['K/DA', 'PROJECT']));
    expect(md).toContain('✔ conforme, 1 famille(s) à ajouter à la liste cible (PR)');
    expect(md).toContain('| Extra | proposée mais hors liste cible | 9 | 9 | nouvelle au seuil : à ajouter à la liste cible (PR automatique, T14) |');
  });

  it('K/DA à 5 champions est conforme car pinned', () => {
    expect(checkFamilies(catalog, target(['K/DA', 'PROJECT', 'Extra'])).ok).toBe(true);
  });
});

describe('scénario 3 : catalogue publié contre la liste cible', () => {
  it('aucun écart bloquant, et le rapport versionné est à jour (quel que soit le patch publié, T14)', async () => {
    const t = TargetFamiliesSchema.parse(JSON.parse(readFileSync(join(REPO_ROOT, 'data/target-families.json'), 'utf8')));
    const r = await checkPublishedFamilies(REPO_ROOT);
    expect(r.errors).toEqual([]);
    expect(r.check).toMatchObject({ targets: t.families.length, ok: true });
    expect(r.markdown).toBe(readFileSync(join(REPO_ROOT, FAMILIES_DIFF_PATH), 'utf8'));
  });

  it('16.23.1 (copie figée) : les 107 familles cibles sont présentes et proposées, sans écart', () => {
    const t = TargetFamiliesSchema.parse(JSON.parse(readFileSync(join(REPO_ROOT, 'data/target-families.json'), 'utf8')));
    const frozen = CatalogSchema.parse(JSON.parse(readFileSync(join(REPO_ROOT, 'tests/fixtures/catalog-16.23.1.json'), 'utf8')));
    const r = checkFamilies(frozen, { ...t, families: t.families.slice(0, 107) });
    expect(r).toMatchObject({ targets: 107, present: 107, listed: 107, gaps: [], ok: true });
  });
});
