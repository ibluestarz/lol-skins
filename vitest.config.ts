import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
    // T07 : `pnpm test` mesure la couverture du domaine et échoue sous 90 %.
    // T08 : la logique pure de l'éditeur (glisser-déposer, textes des cartes) est mesurée aussi.
    // T09 : périmètre dans l'URL et modèle des sélecteurs.
    // T11 : pile d'annulation et stockage local.
    // T16 : modèle, mise en page et PDF de l'export en image (le rendu canvas est couvert par les E2E).
    coverage: {
      enabled: true,
      provider: 'v8',
      include: ['src/domain/**/*.ts', 'src/editor/dnd.ts', 'src/editor/cardText.ts', 'src/editor/skinPicker.ts', 'src/editor/history.ts', 'src/data/storage.ts', 'src/app/scopeUrl.ts', 'src/selector/selectorModel.ts', 'src/export/model.ts', 'src/export/layout.ts', 'src/export/pdf.ts'],
      exclude: ['src/**/*.test.ts', 'src/domain/__fixtures__/**'],
      reporter: ['text-summary', 'text'],
      thresholds: { lines: 90, statements: 90, functions: 90, branches: 90 },
    },
  },
});
