import { readFileSync } from 'node:fs';

// The github.com pages of tests/fixtures/github-dom: anonymous public captures reduced to their
// structure, the page owner renamed `example-user` (T7.04; logged-in captures follow in T7.02).

export type GitHubDomFixture = 'stars-tab' | 'repos-tab' | 'repo-page' | 'org-repositories';

export function githubDomHtml(name: GitHubDomFixture): string {
  return readFileSync(new URL(`./github-dom/${name}.html`, import.meta.url), 'utf8');
}

/** A parsed copy of a fixture page; needs a DOM (jsdom). */
export function githubDomDocument(name: GitHubDomFixture): Document {
  return new DOMParser().parseFromString(githubDomHtml(name), 'text/html');
}
