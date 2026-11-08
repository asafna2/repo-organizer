// @vitest-environment jsdom
// T7.12, R32 (A42): the DOM drift check of the injected UI's anchors. In the normal test run it
// reads the fixtures of tests/fixtures/github-dom; the weekly workflow (.github/workflows/
// dom-drift.yml) fetches the same public pages of github.com anonymously into DOM_DRIFT_DIR and runs
// this file on them, so a change on GitHub's side shows up there before users notice. It checks the
// anchors the content script needs: repository links in headings on the stars and repositories
// tabs, the title of a repository page, the main element of an organization page, and the color
// mode attributes on <html> (D53).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { findMainContent, findRepoCards, findRepoTitle } from '../../src/features/inject/selectors';

const DIR = process.env.DOM_DRIFT_DIR ?? resolve(process.cwd(), 'tests', 'fixtures', 'github-dom');
/** The repository of repo-page.html: renamed in the fixture, real in the workflow. */
const REPO = process.env.DOM_DRIFT_REPO ?? 'example-user/Hello-World';
const PAGES = ['stars-tab', 'repos-tab', 'repo-page', 'org-repositories'] as const;

function page(name: (typeof PAGES)[number]): Document {
  return new DOMParser().parseFromString(
    readFileSync(resolve(DIR, `${name}.html`), 'utf8'),
    'text/html',
  );
}

describe('the anchors of the injected UI on github.com pages', () => {
  it.each(['stars-tab', 'repos-tab'] as const)('finds repository cards on the %s', (name) => {
    expect(findRepoCards(page(name)).length).toBeGreaterThan(0);
  });

  it('finds the title of a repository page', () => {
    expect(findRepoTitle(page('repo-page'), REPO)).not.toBeNull();
  });

  it('finds the main element of an organization page', () => {
    expect(findMainContent(page('org-repositories'))).not.toBeNull();
  });

  it.each(PAGES)('finds the color mode attributes on <html> of the %s', (name) => {
    const root = page(name).documentElement;

    expect(root.getAttribute('data-color-mode')).toMatch(/^(?:light|dark|auto)$/u);
    expect(root.getAttribute('data-light-theme')).toMatch(/\S/u);
    expect(root.getAttribute('data-dark-theme')).toMatch(/\S/u);
  });
});
