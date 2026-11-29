// Catalogue figé des tests du domaine : 16.23.1 (T05 + T06), versionné dans git et validé par le schéma.
// On ne lit ni current.json ni public/catalog/ : la synchro automatique (T14) publie de nouveaux patchs et peut
// réécrire un catalogue de même version (gammes en retard). La copie figée vit dans tests/fixtures/.
import { readFileSync } from 'node:fs';
import { type Catalog, CatalogSchema } from '../../catalog/schema.ts';

export const FROZEN_VERSION = '16.23.1';

export const catalog: Catalog = CatalogSchema.parse(
  JSON.parse(readFileSync(new URL(`../../../tests/fixtures/catalog-${FROZEN_VERSION}.json`, import.meta.url), 'utf8')),
);

export interface FixtureExample {
  label: string;
  mode: string;
  input: (number | string)[];
  key: string;
  cards: number;
  champions: number;
  bases: number;
}

/** Fixture T01 (`reports/rules-examples.json`) : les 15 exemples à rejouer et les totaux. */
export const fixture = JSON.parse(readFileSync(new URL('../../../reports/rules-examples.json', import.meta.url), 'utf8')) as {
  totals: { champions: number; entries: number; bases: number; nonBase: number; byRarity: Record<string, number> };
  examples: FixtureExample[];
};

export const SWAIN = 50;
export const FIZZ = 105;
export const NOCTURNE = 56;
