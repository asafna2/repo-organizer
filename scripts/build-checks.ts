// T1.18, D54: checks on the built extensions in .output/<target>, run by `pnpm check:build` at the
// end of `pnpm build:all`. The bundled woff2 faces and their OFL licenses are present, no other
// font format ships, the manifest CSP allows fonts from the extension only, no file mentions a
// Google font host, and the production bundles never call console.log (ER-4, D35).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, extname, join, relative, sep } from 'node:path';

export const BUILD_TARGETS = ['chrome-mv3', 'edge-mv3', 'firefox-mv3'] as const;

export const EXTENSION_PAGES_CSP = "script-src 'self'; object-src 'self'; font-src 'self'";

/** The faces declared in src/assets/fonts/fonts.css. */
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
] as const;

/** Copied from public/licenses into the root of every build. */
export const FONT_LICENSES = [
  'licenses/Heebo-OFL.txt',
  'licenses/SecularOne-OFL.txt',
  'licenses/SpaceMono-OFL.txt',
] as const;

const FONT_FILE = /\.(?:woff2?|ttf|otf|eot)$/i;
const FONT_HOST = /fonts\.(?:googleapis|gstatic)\.com/i;
const CONSOLE_LOG = /\bconsole\.log\b/;
const TEXT_FILES: ReadonlySet<string> = new Set(['.css', '.html', '.js', '.json', '.mjs', '.txt']);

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
      (file) => `unexpected font file ${file}: only the woff2 faces of fonts.css ship`,
    ),
  ];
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

function cspProblems(root: string, files: readonly string[]): readonly string[] {
  if (!files.includes('manifest.json')) {
    return ['no manifest.json'];
  }
  const manifest: unknown = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));
  const csp = field(field(manifest, 'content_security_policy'), 'extension_pages');
  return csp === EXTENSION_PAGES_CSP
    ? []
    : [
        `content_security_policy.extension_pages is ${csp === undefined ? 'missing' : JSON.stringify(csp)}, ` +
          `expected ${JSON.stringify(EXTENSION_PAGES_CSP)}`,
      ];
}

function contentProblems(root: string, files: readonly string[]): readonly string[] {
  return files
    .filter((file) => TEXT_FILES.has(extname(file)))
    .flatMap((file) => {
      const text = readFileSync(join(root, file), 'utf8');
      return [
        ...(FONT_HOST.test(text) ? [`${file} mentions a Google font host`] : []),
        ...(extname(file) === '.js' && CONSOLE_LOG.test(text) ? [`${file} calls console.log`] : []),
      ];
    });
}

/** Problems with one built target, each prefixed with the target name; empty when it passes. */
export function checkTarget(outputDir: string, target: string): readonly string[] {
  const root = join(outputDir, target);
  if (!existsSync(root)) {
    return [`${target}: no build output in ${root}; run pnpm build:all first`];
  }
  const files = listFiles(root);
  return [
    ...fontProblems(files),
    ...licenseProblems(root, files),
    ...cspProblems(root, files),
    ...contentProblems(root, files),
  ].map((problem) => `${target}: ${problem}`);
}

export function checkBuild(
  outputDir: string,
  targets: readonly string[] = BUILD_TARGETS,
): readonly string[] {
  return targets.flatMap((target) => checkTarget(outputDir, target));
}
