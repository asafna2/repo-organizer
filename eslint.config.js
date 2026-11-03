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

// Visible or accessible text in these attributes must come from i18n too (FR-16).
const TEXT_ATTRIBUTES =
  'alt|aria-description|aria-label|aria-placeholder|aria-roledescription|aria-valuetext|label|placeholder|title';
const TEXT_ATTRIBUTE = `JSXAttribute[name.name=/^(${TEXT_ATTRIBUTES})$/]`;
const I18N_ATTRIBUTE_MESSAGE =
  'Text in this attribute is visible or read aloud: take it from i18n (FR-16).';

/** Text inside a t(...) call is a message key or a parameter, not visible text. */
function outsideTCall(node) {
  return `:not(CallExpression[callee.name='t'] ${node}, CallExpression[callee.property.name='t'] ${node})`;
}

// The value of a text attribute holds no literal text: not title="Delete", not
// aria-label={'Close'}, {open ? 'Hide' : 'Show'}, {name || 'Search'} or {`Delete ${name}`}.
// alt="" stays allowed: it marks a decorative image. tests/static/eslint-guards.test.ts runs
// these selectors on samples.
const I18N_ATTRIBUTE_SELECTORS = [
  `${TEXT_ATTRIBUTE}[value.type='Literal'][value.value=/\\S/]`,
  `${TEXT_ATTRIBUTE} > JSXExpressionContainer Literal[value=/\\S/]${outsideTCall('Literal')}`,
  `${TEXT_ATTRIBUTE} > JSXExpressionContainer TemplateElement[value.raw=/\\S/]${outsideTCall('TemplateElement')}`,
];

// D35: only src/shared/logger.ts writes to the console. no-console misses globalThis.console
// and an alias such as `const out = console`, so product code may not name console at all.
const CONSOLE_MESSAGE = 'Log through src/shared/logger.ts (D35), not the console.';

export default defineConfig(
  globalIgnores([
    'spikes/',
    '.output/',
    '.output-e2e/',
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
    // T1.19, FR-16: every visible string goes through i18n, so English and Hebrew both exist.
    files: ['src/**/*.tsx'],
    ignores: ['**/*.test.tsx'],
    rules: {
      'react/jsx-no-literals': ['error', { noStrings: true, ignoreProps: true }],
      'no-restricted-syntax': [
        'error',
        ...I18N_ATTRIBUTE_SELECTORS.map((selector) => ({
          selector,
          message: I18N_ATTRIBUTE_MESSAGE,
        })),
      ],
    },
  },
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-globals': ['error', { name: 'console', message: CONSOLE_MESSAGE }],
      'no-restricted-properties': [
        'error',
        ...['globalThis', 'window', 'self'].map((object) => ({
          object,
          property: 'console',
          message: CONSOLE_MESSAGE,
        })),
      ],
    },
  },
  {
    // PRD 3.10: the content script runs on github.com and never touches the token. WXT accepts
    // both entrypoint shapes, a file and a folder. An import of auth code through a shared module
    // is not caught here: P7 adds a build check on the content script bundle for that.
    files: ['src/entrypoints/*.content.{ts,tsx}', 'src/entrypoints/*.content/**'],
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
    files: ['**/*.test.{ts,tsx}', 'tests/**'],
    rules: { 'max-lines-per-function': 'off' },
  },
  prettierConfig,
);
