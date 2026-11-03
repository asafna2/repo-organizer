// @ts-check
// ESLint flat config: the mechanical side of the engineering rules (PRD D36, ER-2..ER-4).
import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import { builtinRules } from 'eslint/use-at-your-own-risk';
import prettierConfig from 'eslint-config-prettier';
import functional from 'eslint-plugin-functional';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

const maxLinesRule = builtinRules.get('max-lines');
if (maxLinesRule === undefined) {
  throw new Error('ESLint no longer ships the core max-lines rule.');
}

// ESLint allows one severity per rule, so the core max-lines rule is registered a second time
// under a local plugin name: a warning above 400 lines and an error above 800 (D36, ER-2).
const local = { rules: { 'max-lines': maxLinesRule } };

export default defineConfig(
  globalIgnores([
    'spikes/',
    '.output/',
    '.wxt/',
    'coverage/',
    'playwright-report/',
    'test-results/',
    'research_notes/',
    'reports/',
  ]),
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    // Root config files are plain JavaScript and are not part of the TypeScript program.
    files: ['**/*.js'],
    extends: [tseslint.configs.disableTypeChecked],
  },
  {
    plugins: { local },
    rules: {
      'no-console': 'error',
      'max-lines': ['warn', { max: 400 }],
      'local/max-lines': ['error', { max: 800 }],
      'max-lines-per-function': [
        'error',
        { max: 50, skipBlankLines: true, skipComments: true, IIFEs: true },
      ],
      'max-depth': ['error', 4],
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    plugins: { functional },
    rules: {
      // ER-3. React refs are the one sanctioned mutation: `ref.current = value`.
      'functional/immutable-data': ['error', { ignoreAccessorPattern: ['*.current'] }],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true }],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended],
  },
  {
    files: ['**/*.tsx'],
    extends: [react.configs.flat.recommended, react.configs.flat['jsx-runtime']],
    settings: { react: { version: 'detect' } },
    rules: {
      'react/no-danger': 'error',
      'react/prop-types': 'off',
    },
  },
  {
    // PRD 3.10: the content script runs on github.com and never touches the token.
    files: ['src/entrypoints/github.content/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@/features/auth',
                '@/features/auth/**',
                '~/features/auth',
                '~/features/auth/**',
                '**/features/auth',
                '**/features/auth/**',
              ],
              message:
                'The content script must not import auth code: the token stays out of github.com pages.',
            },
          ],
        },
      ],
    },
  },
  {
    // D35: the logger is the only module that may write to the console.
    files: ['src/shared/logger.ts'],
    rules: { 'no-console': 'off' },
  },
  {
    files: ['**/*.test.{ts,tsx}', 'tests/**'],
    rules: { 'max-lines-per-function': 'off' },
  },
  prettierConfig,
);
