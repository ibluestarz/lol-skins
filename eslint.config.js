import js from '@eslint/js';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'playwright-report', 'test-results', '.wrangler', 'node_modules'] },

  // TypeScript (type-aware) : app, tests, configs, scripts.
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.strictTypeChecked, ...tseslint.configs.stylisticTypeChecked],
    languageOptions: {
      ecmaVersion: 2023,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      // Contredit no-non-null-assertion (strict) : on garde `as T`, explicite, plutôt que `!`.
      '@typescript-eslint/non-nullable-type-assertion-style': 'off',
    },
  },

  // React (navigateur) : hooks, Fast Refresh, accessibilité.
  {
    files: ['src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat['recommended-latest'], reactRefresh.configs.vite, jsxA11y.flatConfigs.strict],
    languageOptions: { globals: globals.browser },
  },

  // Outillage Node.
  {
    files: ['*.{js,ts}', 'scripts/**', 'tests/**'],
    languageOptions: { globals: globals.node },
  },

  // JavaScript : règles de base seulement, sans information de type.
  // scripts/rules-examples.mjs est le contrat de référence de T01 : il est lu, jamais reformaté.
  {
    files: ['**/*.{js,mjs}'],
    extends: [js.configs.recommended],
    languageOptions: { globals: globals.node },
  },
);
