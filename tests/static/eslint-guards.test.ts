// T1.05, T1.19, D35: the guards of eslint.config.js, taken from the real config and run on
// sample code. The content-script import ban covers both WXT entrypoint shapes, the i18n rules
// catch literal text in text attributes in any form, and console output cannot get around
// no-console through globalThis or an alias.
import { ESLint, Linter } from 'eslint';
import react from 'eslint-plugin-react';
import { fileURLToPath } from 'node:url';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const eslint = new ESLint({ cwd: ROOT });
// The first config lookup loads eslint.config.js and every plugin; on a busy machine (a coverage
// run, other jobs) that alone can pass Vitest's default 5 s.
const FIRST_LOOKUP_MS = 30_000;

async function rulesFor(path: string): Promise<Linter.RulesRecord> {
  const config: unknown = await eslint.calculateConfigForFile(path);
  return (config as { readonly rules: Linter.RulesRecord }).rules;
}

async function pickRules(path: string, names: readonly string[]): Promise<Linter.RulesRecord> {
  const rules = await rulesFor(path);
  return Object.fromEntries(
    names.flatMap((name): (readonly [string, Linter.RuleEntry])[] => {
      const entry = rules[name];
      return entry === undefined ? [] : [[name, entry]];
    }),
  );
}

/** The ids of the rules that report `code`, linted as a file at `path` with `rules` only. */
function reportsOf(code: string, path: string, rules: Linter.RulesRecord): readonly string[] {
  const linter = new Linter({ configType: 'flat' });
  const config: Linter.Config = {
    files: ['**/*.ts', '**/*.tsx'],
    languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { react },
    rules,
  };
  return linter.verify(code, [config], { filename: path }).map((message) => {
    expect(message.fatal, message.message).not.toBe(true);
    return message.ruleId ?? '';
  });
}

function isOn(setting: Linter.RuleEntry | undefined): boolean {
  const severity = Array.isArray(setting) ? setting[0] : setting;
  return severity !== undefined && severity !== 0 && severity !== 'off';
}

describe('the content-script import guard', () => {
  it.each([
    'src/entrypoints/github.content.ts',
    'src/entrypoints/github.content.tsx',
    'src/entrypoints/github.content/index.ts',
    'src/entrypoints/github.content/ui/Panel.tsx',
  ])(
    'applies to %s',
    async (path) => {
      expect(isOn((await rulesFor(path))['no-restricted-imports'])).toBe(true);
    },
    FIRST_LOOKUP_MS,
  );

  it('does not apply to the extension pages', async () => {
    expect(
      isOn((await rulesFor('src/entrypoints/dashboard/App.tsx'))['no-restricted-imports']),
    ).toBe(false);
  });

  it.each([
    "import { read } from '@/features/auth/token-store';",
    "import { read } from '~/features/auth';",
    "import { read } from '../../features/auth/token-store';",
  ])('rejects %s', async (code) => {
    const path = 'src/entrypoints/github.content.ts';
    const rules = await pickRules(path, ['no-restricted-imports']);

    expect(reportsOf(`${code}\nexport const all = [read];`, path, rules)).toEqual([
      'no-restricted-imports',
    ]);
  });

  it('allows the shared modules', async () => {
    const path = 'src/entrypoints/github.content/index.ts';
    const rules = await pickRules(path, ['no-restricted-imports']);

    expect(reportsOf("import { a } from '@/shared/logger';\nexport { a };", path, rules)).toEqual(
      [],
    );
  });
});

describe('the i18n rules for JSX', () => {
  const PATH = 'src/entrypoints/dashboard/Probe.tsx';
  const rulesOf = () => pickRules(PATH, ['react/jsx-no-literals', 'no-restricted-syntax']);
  const inComponent = (jsx: string) =>
    `export function Probe({ name, open, part }: { name: string; open: boolean; part: string }) {\n` +
    `  return ${jsx};\n}\n`;

  it.each([
    '<p>Hardcoded text</p>',
    '<img alt="A literal alt" src="x.png" />',
    '<button aria-label="Close">{name}</button>',
    "<button aria-label={'Close the panel'}>{name}</button>",
    '<button title={`Delete ${name}`}>{name}</button>',
    "<button aria-label={open ? 'Collapse' : 'Expand'}>{name}</button>",
    "<input placeholder={name || 'Search'} />",
    "<span title={'Owner: ' + name}>{name}</span>",
  ])('catch %s', async (jsx) => {
    expect(reportsOf(inComponent(jsx), PATH, await rulesOf()).length).toBeGreaterThan(0);
  });

  it.each([
    "<button aria-label={t('theme.legend')}>{t('theme.legend')}</button>",
    "<p title={t('app.version', { version: '1' })}>{name}</p>",
    '<button aria-label={t(`theme.${part}`)}>{name}</button>',
    "<button aria-label={open ? t('theme.dark') : t('theme.light')}>{name}</button>",
    '<img alt="" src="decorative.png" />',
    '<img alt={\'\'} src="decorative.png" />',
    '<span title={`${name}`}>{name}</span>',
    '<span title={name}>{name}</span>',
    '<input type="radio" value="light" />',
  ])('allow %s', async (jsx) => {
    const code = `const t = (key: string, params?: object) => key + String(params);\n${inComponent(jsx)}`;
    expect(reportsOf(code, PATH, await rulesOf())).toEqual([]);
  });
});

describe('the console guards', () => {
  const PATH = 'src/shared/probe.ts';
  const rulesOf = () =>
    pickRules(PATH, ['no-console', 'no-restricted-globals', 'no-restricted-properties']);

  it.each([
    "console.log('direct');",
    "globalThis.console.log('through globalThis');",
    "window.console.warn('through window');",
    "self.console.error('through self');",
    "const out = console;\nout.log('through an alias');",
  ])('catch %j', async (code) => {
    expect(reportsOf(code, PATH, await rulesOf()).length).toBeGreaterThan(0);
  });

  it('leave test files free to spy on the console', async () => {
    const rules = await rulesFor('src/shared/logger.test.ts');

    expect(isOn(rules['no-restricted-globals'])).toBe(false);
    expect(isOn(rules['no-restricted-properties'])).toBe(false);
  });
});
