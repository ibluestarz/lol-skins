import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Family } from '../../src/catalog/schema.ts';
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

  it('K/DA à 5 champions est conforme car pinned', () => {
    expect(checkFamilies(catalog, target(['K/DA', 'PROJECT', 'Extra'])).ok).toBe(true);
  });
});

describe('scénario 3 : catalogue publié 16.23.1 contre la liste cible', () => {
  it('chacune des familles cibles est présente et proposée, sans écart, et le rapport versionné est à jour', async () => {
    const t = TargetFamiliesSchema.parse(JSON.parse(readFileSync(join(REPO_ROOT, 'data/target-families.json'), 'utf8')));
    const r = await checkPublishedFamilies(REPO_ROOT);
    expect(r.errors).toEqual([]);
    expect(r.check).toMatchObject({ targets: t.families.length, present: t.families.length, listed: t.families.length, gaps: [], ok: true });
    expect(t.families).toHaveLength(107);
    expect(r.markdown).toBe(readFileSync(join(REPO_ROOT, FAMILIES_DIFF_PATH), 'utf8'));
  });
});
