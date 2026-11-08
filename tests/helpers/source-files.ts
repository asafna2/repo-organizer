// Static checks over the source tree (T1.06 logical utilities, T1.17 highlight scope): read
// every file under src/ with the given extensions and report each line that matches a pattern.
import { readdirSync, readFileSync } from 'node:fs';
import { extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SRC_DIR = fileURLToPath(new URL('../../src/', import.meta.url));

export interface SourceFile {
  /** Path relative to src/, with forward slashes. */
  readonly path: string;
  readonly text: string;
}

export interface Finding {
  readonly path: string;
  readonly line: number;
  readonly match: string;
}

export function readSourceFiles(extensions: readonly string[]): readonly SourceFile[] {
  return readdirSync(SRC_DIR, { recursive: true, encoding: 'utf8' })
    .map((path) => path.split(sep).join('/'))
    .filter((path) => extensions.includes(extname(path)))
    .map((path) => ({ path, text: readFileSync(join(SRC_DIR, path), 'utf8') }));
}

export function readSourceFile(path: string): string {
  return readFileSync(join(SRC_DIR, path), 'utf8');
}

/** Test files may name what they check for; they are not part of the product. */
export function isTestFile(path: string): boolean {
  return /\.test\.tsx?$/.test(path);
}

function globalPattern(pattern: RegExp): RegExp {
  return pattern.global ? pattern : new RegExp(pattern.source, `${pattern.flags}g`);
}

export function findMatches(files: readonly SourceFile[], pattern: RegExp): readonly Finding[] {
  const search = globalPattern(pattern);
  return files.flatMap((file) =>
    file.text.split('\n').flatMap((text, index) =>
      Array.from(text.matchAll(search), (match) => ({
        path: file.path,
        line: index + 1,
        match: match[0],
      })),
    ),
  );
}
