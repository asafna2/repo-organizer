// T1.18, D54: checks on the built extensions in .output/<target>, run by `pnpm check:build` at the
// end of `pnpm build:all`. The bundled woff2 faces and their OFL licenses are present (the faces of
// the new look within their size budget, D64), no other font format ships, the manifest has exactly the CSP, permissions, hosts, page resources and
// content scripts of scripts/manifest-expectations.ts, no file mentions a Google font host, the
// production bundles never call console.log (ER-4, D35), and the content script bundles carry
// no auth code (PRD 3.10, Phase 7).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, extname, join, relative, sep } from 'node:path';
import { AUTH_SECRET_KEYS } from '../src/features/auth/auth-keys.ts';
import {
  BUILD_TARGETS,
  MANIFEST_EXPECTATIONS,
  PINNED_MANIFEST_KEYS,
  type ManifestExpectation,
} from './manifest-expectations.ts';

export { BUILD_TARGETS, EXTENSION_PAGES_CSP } from './manifest-expectations.ts';

/** The expected manifest of each target; tests pass their own. */
export type ManifestExpectations = Readonly<Partial<Record<string, ManifestExpectation>>>;

/** D64 (N5): the faces of the new look, declared in src/assets/fonts/new-look-fonts.css. */
export const NEW_LOOK_FONT_FACES = [
  'rubik-hebrew-wght-normal',
  'rubik-latin-wght-normal',
  'space-grotesk-latin-wght-normal',
] as const;

/** The three variable faces of the new look stay small: about 66 KB today. */
export const NEW_LOOK_FONT_BUDGET = 80_000;

/** The faces declared in src/assets/fonts/fonts.css and new-look-fonts.css. */
export const FONT_FACES = [
  'heebo-hebrew-400-normal',
  'heebo-latin-400-normal',
  'heebo-hebrew-500-normal',
  'heebo-latin-500-normal',
  'heebo-hebrew-700-normal',
  'heebo-latin-700-normal',
  'heebo-hebrew-800-normal',
  'heebo-latin-800-normal',
  'secular-one-hebrew-400-normal',
  'secular-one-latin-400-normal',
  'space-mono-latin-400-normal',
  'space-mono-latin-700-normal',
  ...NEW_LOOK_FONT_FACES,
] as const;

/** Copied from public/licenses into the root of every build. */
export const FONT_LICENSES = [
  'licenses/Heebo-OFL.txt',
  'licenses/SecularOne-OFL.txt',
  'licenses/SpaceMono-OFL.txt',
  'licenses/Rubik-OFL.txt',
  'licenses/SpaceGrotesk-OFL.txt',
] as const;

const FONT_FILE = /\.(?:woff2?|ttf|otf|eot)$/i;
const FONT_HOST = /fonts\.(?:googleapis|gstatic)\.com/i;
const CONSOLE_LOG = /\bconsole\.log\b/;
// Security review M1: only E2E builds (in .output-e2e) talk to a local mock server. Whole URLs
// only: Dexie carries the bare word localhost in a regular expression. Review L1: every http URL
// is parsed, so spellings that parsing resolves to a loopback host (http://127.1, 0x7f000001,
// [0:0::1], *.localhost, 0.0.0.0) are caught as well.
const HTTP_URL = /http:\/\/[^\s"'`<>\\]+/gi;
const LOOPBACK_V4 = /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/;
const LOOPBACK_HOSTS: ReadonlySet<string> = new Set(['localhost', '0.0.0.0', '[::1]', '[::]']);

function isLoopbackHost(hostname: string): boolean {
  return (
    LOOPBACK_HOSTS.has(hostname) ||
    hostname.endsWith('.localhost') ||
    LOOPBACK_V4.test(hostname) ||
    hostname.startsWith('[::ffff:7f')
  );
}

/** The first http URL of `text` on a loopback host, as `http://<host>`; undefined when none. */
function loopbackUrl(text: string): string | undefined {
  return Array.from(text.matchAll(HTTP_URL), ([candidate]) =>
    URL.canParse(candidate) ? new URL(candidate).hostname : '',
  )
    .filter(isLoopbackHost)
    .map((hostname) => `http://${hostname}`)[0];
}
const TEXT_FILES: ReadonlySet<string> = new Set(['.css', '.html', '.js', '.json', '.mjs', '.txt']);

// PRD 3.10, Phase 7: the content script runs on github.com and must never reach the token. The
// ESLint rule stops a direct import of features/auth, and tests/static/content-script-closure
// follows every import; these markers catch auth code in the built bundle whatever brought it.
// Security review L2: the keys come from the auth module's own constants (auth-keys.ts imports
// nothing, so Node reads it here), with any `:<version>` suffix. Only quoted keys count: message
// keys such as "errors.auth.tokenFormat" contain the bare words. Any Authorization word (case
// sensitive: the logger redacts a lower-case "authorization") and the API host count too.
const CONTENT_SCRIPT_DIR = 'content-scripts/';

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** A quoted key, alone or followed by a `:` suffix such as `:v1` or `:${version}`. */
function quotedKey(key: string): RegExp {
  return new RegExp(`["'\`]${escapeRegExp(key)}(?:["'\`]|:)`);
}

const AUTH_MARKERS: readonly (readonly [string, RegExp])[] = [
  ...AUTH_SECRET_KEYS.map((key): readonly [string, RegExp] => [`the key ${key}`, quotedKey(key)]),
  ['a Bearer header', /Bearer (?:\$\{|["'`])/],
  ['an Authorization header', /\bAuthorization\b/],
  ['the GitHub API host', /api\.github\.com/],
];

/** Every file under `root`, relative to it, with forward slashes. */
function listFiles(root: string): readonly string[] {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(root, join(entry.parentPath, entry.name)).split(sep).join('/'));
}

/** The face a built font file belongs to: Vite names them `<face>-<hash>.woff2`. */
function faceOf(file: string): string | undefined {
  const name = basename(file);
  return FONT_FACES.find((face) => name === `${face}.woff2` || name.startsWith(`${face}-`));
}

function fontProblems(files: readonly string[]): readonly string[] {
  const fonts = files.filter((file) => FONT_FILE.test(file));
  const woff2 = fonts.filter((file) => file.endsWith('.woff2'));
  const missing = FONT_FACES.filter((face) => !woff2.some((file) => faceOf(file) === face));
  const unexpected = fonts.filter((file) => !file.endsWith('.woff2') || faceOf(file) === undefined);
  return [
    ...missing.map((face) => `no woff2 file for ${face}`),
    ...unexpected.map(
      (file) =>
        `unexpected font file ${file}: only the woff2 faces of fonts.css and new-look-fonts.css ship`,
    ),
  ];
}

function newLookFontProblems(root: string, files: readonly string[]): readonly string[] {
  const faces: readonly string[] = NEW_LOOK_FONT_FACES;
  const bytes = files
    .filter((file) => file.endsWith('.woff2') && faces.includes(faceOf(file) ?? ''))
    .reduce((total, file) => total + statSync(join(root, file)).size, 0);
  return bytes > NEW_LOOK_FONT_BUDGET
    ? [
        `the new look fonts take ${String(bytes)} bytes, ` +
          `over their budget of ${String(NEW_LOOK_FONT_BUDGET)}`,
      ]
    : [];
}

function licenseProblems(root: string, files: readonly string[]): readonly string[] {
  return FONT_LICENSES.filter(
    (license) =>
      !files.includes(license) ||
      !readFileSync(join(root, license), 'utf8').includes('SIL Open Font License'),
  ).map((license) => `missing or wrong OFL license ${license}`);
}

function field(value: unknown, key: string): unknown {
  return typeof value === 'object' && value !== null
    ? (value as Readonly<Record<string, unknown>>)[key]
    : undefined;
}

function cspProblems(manifest: unknown, expected: string): readonly string[] {
  const csp = field(field(manifest, 'content_security_policy'), 'extension_pages');
  return csp === expected
    ? []
    : [
        `content_security_policy.extension_pages is ${csp === undefined ? 'missing' : JSON.stringify(csp)}, ` +
          `expected ${JSON.stringify(expected)}`,
      ];
}

/** Lists of strings compare as sets, and objects compare by value whatever their key order. */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) {
    const items: readonly unknown[] = value.map(canonical);
    const strings = items.filter((item): item is string => typeof item === 'string');
    return strings.length === items.length ? strings.toSorted() : items;
  }
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(
      Object.entries(value)
        .map(([key, item]): [string, unknown] => [key, canonical(item)])
        .toSorted(([left], [right]) => left.localeCompare(right)),
    );
  }
  return value;
}

function pinnedKeyProblems(manifest: unknown, expectation: ManifestExpectation): readonly string[] {
  return PINNED_MANIFEST_KEYS.flatMap((key) => {
    const actual = field(manifest, key) ?? [];
    const expected = expectation[key];
    return JSON.stringify(canonical(actual)) === JSON.stringify(canonical(expected))
      ? []
      : [`${key} is ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`];
  });
}

/** T7.17: the toolbar action as a whole, when the expectation names one. */
function actionProblems(manifest: unknown, expectation: ManifestExpectation): readonly string[] {
  if (expectation.action === undefined) {
    return [];
  }
  const actual = field(manifest, 'action');
  return JSON.stringify(canonical(actual)) === JSON.stringify(canonical(expectation.action))
    ? []
    : [`action is ${JSON.stringify(actual)}, expected ${JSON.stringify(expectation.action)}`];
}

function manifestProblems(
  root: string,
  files: readonly string[],
  expectation: ManifestExpectation | undefined,
): readonly string[] {
  if (!files.includes('manifest.json')) {
    return ['no manifest.json'];
  }
  if (expectation === undefined) {
    return ['no manifest expectations for this target in scripts/manifest-expectations.ts'];
  }
  const manifest: unknown = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));
  return [
    ...cspProblems(manifest, expectation.extensionPagesCsp),
    ...pinnedKeyProblems(manifest, expectation),
    ...actionProblems(manifest, expectation),
  ];
}

function scriptProblems(file: string, text: string): readonly string[] {
  if (extname(file) !== '.js') {
    return [];
  }
  const loopback = loopbackUrl(text);
  return [
    ...(CONSOLE_LOG.test(text) ? [`${file} calls console.log`] : []),
    ...(loopback === undefined
      ? []
      : [
          `${file} names the loopback URL ${loopback}; ` +
            'release builds talk to https://api.github.com only',
        ]),
  ];
}

/** The script files the manifest's content_scripts list. */
function listedContentScripts(manifest: unknown): readonly string[] {
  const entries = field(manifest, 'content_scripts');
  return Array.isArray(entries)
    ? entries.flatMap((entry: unknown) => {
        const js = field(entry, 'js');
        return Array.isArray(js) ? js.filter((file) => typeof file === 'string') : [];
      })
    : [];
}

function readManifest(root: string, files: readonly string[]): unknown {
  return files.includes('manifest.json')
    ? JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'))
    : null;
}

function authProblems(root: string, files: readonly string[]): readonly string[] {
  const listed = listedContentScripts(readManifest(root, files));
  const scripts = files.filter(
    (file) =>
      listed.includes(file) || (file.startsWith(CONTENT_SCRIPT_DIR) && extname(file) === '.js'),
  );
  return scripts.flatMap((file) => {
    const text = readFileSync(join(root, file), 'utf8');
    const found = AUTH_MARKERS.filter(([, marker]) => marker.test(text)).map(([name]) => name);
    return found.length === 0
      ? []
      : [
          `${file} carries auth code (${found.join(', ')}); ` +
            'the content script must never reach the token',
        ];
  });
}

function contentProblems(root: string, files: readonly string[]): readonly string[] {
  return files
    .filter((file) => TEXT_FILES.has(extname(file)))
    .flatMap((file) => {
      const text = readFileSync(join(root, file), 'utf8');
      return [
        ...(FONT_HOST.test(text) ? [`${file} mentions a Google font host`] : []),
        ...scriptProblems(file, text),
      ];
    });
}

/** Problems with one built target, each prefixed with the target name; empty when it passes. */
export function checkTarget(
  outputDir: string,
  target: string,
  expectations: ManifestExpectations = MANIFEST_EXPECTATIONS,
): readonly string[] {
  const root = join(outputDir, target);
  if (!existsSync(root)) {
    return [`${target}: no build output in ${root}; run pnpm build:all first`];
  }
  const files = listFiles(root);
  const expectation = Object.hasOwn(expectations, target) ? expectations[target] : undefined;
  return [
    ...fontProblems(files),
    ...newLookFontProblems(root, files),
    ...licenseProblems(root, files),
    ...manifestProblems(root, files, expectation),
    ...contentProblems(root, files),
    ...authProblems(root, files),
  ].map((problem) => `${target}: ${problem}`);
}

export function checkBuild(
  outputDir: string,
  targets: readonly string[] = BUILD_TARGETS,
  expectations: ManifestExpectations = MANIFEST_EXPECTATIONS,
): readonly string[] {
  return targets.flatMap((target) => checkTarget(outputDir, target, expectations));
}
