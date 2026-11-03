// The runtime import closure of a source module, read with the TypeScript parser (security review
// L2): every `import` and `export ... from` that is not type-only, side-effect imports and dynamic
// `import()` included, followed through `@/`, `~/` and relative paths to `.ts`, `.tsx` and
// `index` files. A type-only import is erased by the build, so it is not part of the closure; an
// import that names only types inline (`import { type X }`) still counts, which errs on the safe
// side. Bare specifiers are reported as package names. Also finds where a module touches
// `browser.storage` or `chrome.storage` (review L1).
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

export const ROOT = fileURLToPath(new URL('../../', import.meta.url));

export interface ImportClosure {
  /** Source files reached, relative to the root, with forward slashes. */
  readonly files: readonly string[];
  /** Packages reached through bare specifiers. */
  readonly packages: readonly string[];
  /** Specifiers that resolved to no file. */
  readonly unresolved: readonly string[];
}

type Resolved =
  | { readonly kind: 'file'; readonly path: string }
  | { readonly kind: 'package'; readonly name: string }
  | { readonly kind: 'asset' }
  | { readonly kind: 'missing'; readonly specifier: string };

const SOURCE_EXTENSIONS = ['.ts', '.tsx'] as const;

function parse(path: string): ts.SourceFile {
  return ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true);
}

function textOf(node: ts.Expression): readonly string[] {
  return ts.isStringLiteral(node) ? [node.text] : [];
}

function staticSpecifiers(source: ts.SourceFile): readonly string[] {
  return source.statements.flatMap((statement) => {
    if (ts.isImportDeclaration(statement)) {
      const typeOnly = statement.importClause?.phaseModifier === ts.SyntaxKind.TypeKeyword;
      return typeOnly ? [] : textOf(statement.moduleSpecifier);
    }
    if (ts.isExportDeclaration(statement) && statement.moduleSpecifier !== undefined) {
      return statement.isTypeOnly ? [] : textOf(statement.moduleSpecifier);
    }
    return [];
  });
}

function dynamicSpecifiers(node: ts.Node, source: ts.SourceFile): readonly string[] {
  const own =
    ts.isCallExpression(node) &&
    node.expression.kind === ts.SyntaxKind.ImportKeyword &&
    node.arguments[0] !== undefined
      ? textOf(node.arguments[0])
      : [];
  return [...own, ...node.getChildren(source).flatMap((child) => dynamicSpecifiers(child, source))];
}

function packageName(specifier: string): string {
  const parts = specifier.split('/');
  return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : (parts[0] ?? specifier);
}

function basePath(from: string, specifier: string): string | null {
  if (specifier.startsWith('@/') || specifier.startsWith('~/')) {
    return join(ROOT, 'src', specifier.slice(2));
  }
  if (specifier.startsWith('@@/') || specifier.startsWith('~~/')) {
    return join(ROOT, specifier.slice(3));
  }
  return specifier.startsWith('.') ? resolve(dirname(from), specifier) : null;
}

function isFile(path: string): boolean {
  return existsSync(path) && statSync(path).isFile();
}

function resolveSpecifier(from: string, raw: string): Resolved {
  const specifier = raw.split('?')[0] ?? raw;
  const base = basePath(from, specifier);
  if (base === null) {
    return { kind: 'package', name: packageName(specifier) };
  }
  const candidates = [
    base,
    ...SOURCE_EXTENSIONS.map((extension) => `${base}${extension}`),
    ...SOURCE_EXTENSIONS.map((extension) => join(base, `index${extension}`)),
  ];
  const found = candidates.find(isFile);
  if (found === undefined) {
    return { kind: 'missing', specifier: raw };
  }
  const isSource = SOURCE_EXTENSIONS.some((extension) => found.endsWith(extension));
  return isSource ? { kind: 'file', path: found } : { kind: 'asset' };
}

function rel(path: string): string {
  return relative(ROOT, path).split(sep).join('/');
}

/** The runtime closure of `entry` (a path relative to the root). */
export function importClosure(entry: string): ImportClosure {
  let queue: readonly string[] = [join(ROOT, entry)];
  let files: ReadonlySet<string> = new Set();
  let packages: ReadonlySet<string> = new Set();
  let unresolved: ReadonlySet<string> = new Set();
  while (queue.length > 0) {
    const [file, ...rest] = queue;
    queue = rest;
    if (file === undefined || files.has(file)) {
      continue;
    }
    files = new Set([...files, file]);
    const source = parse(file);
    const resolved = [...staticSpecifiers(source), ...dynamicSpecifiers(source, source)].map(
      (specifier) => resolveSpecifier(file, specifier),
    );
    queue = [...queue, ...resolved.flatMap((item) => (item.kind === 'file' ? [item.path] : []))];
    packages = new Set([
      ...packages,
      ...resolved.flatMap((item) => (item.kind === 'package' ? [item.name] : [])),
    ]);
    unresolved = new Set([
      ...unresolved,
      ...resolved.flatMap((item) => (item.kind === 'missing' ? [item.specifier] : [])),
    ]);
  }
  return {
    files: [...files].map(rel).toSorted(),
    packages: [...packages].toSorted(),
    unresolved: [...unresolved].toSorted(),
  };
}

function storageNodes(node: ts.Node, source: ts.SourceFile): readonly ts.Node[] {
  const own =
    ts.isPropertyAccessExpression(node) &&
    node.name.text === 'storage' &&
    ts.isIdentifier(node.expression) &&
    (node.expression.text === 'browser' || node.expression.text === 'chrome')
      ? [node]
      : [];
  return [...own, ...node.getChildren(source).flatMap((child) => storageNodes(child, source))];
}

/** Where the module at `path` (relative to the root) touches `browser.storage` or `chrome.storage`. */
export function storageAccesses(path: string): readonly string[] {
  const source = parse(join(ROOT, path));
  return storageNodes(source, source).map((node) => {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
    return `${path}:${String(line + 1)}`;
  });
}
