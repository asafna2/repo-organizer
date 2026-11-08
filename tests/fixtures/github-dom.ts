import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// The github.com pages of tests/fixtures/github-dom: anonymous public captures reduced to their
// structure, the page owner renamed `example-user` (T7.04; logged-in captures follow in T7.02).
// Paths start at the project root: under jsdom, `import.meta.url` has no file path to resolve.
const FIXTURE_DIR = resolve(process.cwd(), 'tests', 'fixtures', 'github-dom');

export type GitHubDomFixture =
  'stars-tab' | 'repos-tab' | 'repo-page' | 'org-repositories' | `color-mode-${string}`;

export function githubDomHtml(name: GitHubDomFixture): string {
  return readFileSync(resolve(FIXTURE_DIR, `${name}.html`), 'utf8');
}

/** A parsed copy of a fixture page; needs a DOM (jsdom). */
export function githubDomDocument(name: GitHubDomFixture): Document {
  return new DOMParser().parseFromString(githubDomHtml(name), 'text/html');
}
