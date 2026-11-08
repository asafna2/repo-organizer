import { describe, expect, it } from 'vitest';
import {
  detectPage,
  isGitHubLogin,
  isRepoName,
  ownerOfPageUrl,
  pageKeyOf,
  repoOfPageUrl,
  sameFullName,
  type GitHubPage,
} from './page-detect';

const VIEWER = 'example-user';
const at = (path: string) => `https://github.com${path}`;

describe('detectPage: the three surfaces of the viewer (T7.03)', () => {
  it.each<[string, GitHubPage]>([
    ['/example-user?tab=stars', { kind: 'stars-tab', owner: 'example-user' }],
    ['/Example-User?tab=stars', { kind: 'stars-tab', owner: 'Example-User' }],
    ['/example-user?tab=stars&q=react&sort=stars', { kind: 'stars-tab', owner: 'example-user' }],
    ['/example-user?page=2&tab=stars', { kind: 'stars-tab', owner: 'example-user' }],
    ['/example-user/?tab=stars#top', { kind: 'stars-tab', owner: 'example-user' }],
    ['/example-user?tab=repositories', { kind: 'repos-tab', owner: 'example-user' }],
    [
      '/example-user?tab=repositories&q=&type=source&language=',
      { kind: 'repos-tab', owner: 'example-user' },
    ],
    [
      '/example-org/toolkit',
      { kind: 'repo-page', owner: 'example-org', repo: 'toolkit', fullName: 'example-org/toolkit' },
    ],
    [
      '/example-org/tool.kit_v2-x/',
      {
        kind: 'repo-page',
        owner: 'example-org',
        repo: 'tool.kit_v2-x',
        fullName: 'example-org/tool.kit_v2-x',
      },
    ],
    [
      '/example-org/toolkit?tab=readme-ov-file',
      { kind: 'repo-page', owner: 'example-org', repo: 'toolkit', fullName: 'example-org/toolkit' },
    ],
  ])('detects %s', (path, expected) => {
    expect(detectPage(at(path), VIEWER)).toEqual(expected);
  });

  it.each([
    // Reserved paths and list pages are never a repository (T7.03).
    '/settings/profile',
    '/settings',
    '/orgs/example-org/people',
    '/orgs/example-org',
    '/stars/example-user/lists/tools',
    '/stars',
    '/topics/javascript',
    '/sponsors/example-user',
    '/marketplace/actions',
    '/explore',
    '/notifications',
    '/search?q=x',
    '/trending/typescript',
    '/collections/clean-code',
    '/features/actions',
    '/login',
    '/new',
    '/codespaces',
    '/organizations/new',
    '/users/example-user',
    '/apps/example-app',
    '/pulls',
    '/issues',
    // Sub-pages of a repository are not the repository page (decision: the root only).
    '/example-org/toolkit/issues',
    '/example-org/toolkit/tree/main/src',
    '/example-org/toolkit/blob/main/README.md',
    // Not names GitHub allows.
    '/-bad-/toolkit',
    '/example-org/..',
    '/example-org/.',
    '/a_b/toolkit',
    '/',
    '',
  ])('does not take %s for a repository page', (path) => {
    expect(detectPage(at(path), VIEWER).kind).not.toBe('repo-page');
  });

  it('takes the stars tab of someone else for no surface', () => {
    expect(detectPage(at('/someone-else?tab=stars'), VIEWER)).toEqual({ kind: 'other' });
  });

  it('takes no stars tab for its own when the viewer is unknown', () => {
    expect(detectPage(at('/example-user?tab=stars'), null)).toEqual({ kind: 'other' });
  });

  it.each([
    'http://github.com/example-org/toolkit',
    'https://gist.github.com/example-user/abc',
    'https://github.com.example.test/example-org/toolkit',
    'https://example.test/example-org/toolkit',
    'https://github.com:8443/example-org/toolkit',
    'not a url',
  ])('detects nothing on %s', (url) => {
    expect(detectPage(url, VIEWER)).toEqual({ kind: 'other' });
  });
});

describe('detectPage: owner pages (FR-19, T7.21)', () => {
  it.each<[string, GitHubPage]>([
    ['/example-org', { kind: 'owner-page', owner: 'example-org', route: 'profile' }],
    ['/example-org/', { kind: 'owner-page', owner: 'example-org', route: 'profile' }],
    [
      '/example-org?tab=repositories',
      { kind: 'owner-page', owner: 'example-org', route: 'repositories-tab' },
    ],
    [
      '/example-org?tab=repositories&type=source',
      { kind: 'owner-page', owner: 'example-org', route: 'repositories-tab' },
    ],
    [
      '/orgs/example-org/repositories',
      { kind: 'owner-page', owner: 'example-org', route: 'org-repositories' },
    ],
    [
      '/orgs/example-org/repositories?q=lang&type=all',
      { kind: 'owner-page', owner: 'example-org', route: 'org-repositories' },
    ],
  ])('detects %s', (path, expected) => {
    expect(detectPage(at(path), VIEWER)).toEqual(expected);
  });

  it.each([
    '/example-user',
    '/EXAMPLE-USER',
    '/example-user?tab=overview',
    '/example-org?tab=projects',
    '/example-org?tab=packages',
    '/example-org?tab=stars',
    '/orgs/example-org/people',
    '/orgs/example-org/teams',
    '/orgs/settings/repositories',
    '/topics',
    '/sponsors',
    '/settings',
    '/example-org/toolkit',
  ])('does not take %s for an owner page', (path) => {
    expect(detectPage(at(path), VIEWER).kind).not.toBe('owner-page');
  });

  it('takes the own profile for an owner page when the viewer is unknown', () => {
    expect(detectPage(at('/example-user'), null)).toEqual({
      kind: 'owner-page',
      owner: 'example-user',
      route: 'profile',
    });
  });
});

describe('the name rules', () => {
  it.each(['a', 'example-user', 'Example-Org-2', 'x'.repeat(39)])(
    'accepts the login %s',
    (login) => {
      expect(isGitHubLogin(login)).toBe(true);
    },
  );

  it.each(['', '-lead', 'trail-', 'with space', 'a_b', 'x'.repeat(40), 'dot.ted', 'é'])(
    'refuses the login %j',
    (login) => {
      expect(isGitHubLogin(login)).toBe(false);
    },
  );

  it.each(['toolkit', 'tool.kit', 'a_b-c', '.github', 'x'.repeat(100)])(
    'accepts the repo %s',
    (name) => {
      expect(isRepoName(name)).toBe(true);
    },
  );

  it.each(['', '.', '..', 'with space', 'a/b', 'x'.repeat(101), 'naïve'])(
    'refuses the repo %j',
    (name) => {
      expect(isRepoName(name)).toBe(false);
    },
  );

  it('compares full names without case, as GitHub URLs do', () => {
    expect(sameFullName('Example-Org/Toolkit', 'example-org/toolkit')).toBe(true);
    expect(sameFullName('example-org/toolkit', 'example-org/toolkit-2')).toBe(false);
  });
});

describe('the page of a sender URL (background consistency checks)', () => {
  it('gives the repository of a repository page and nothing elsewhere', () => {
    expect(repoOfPageUrl(at('/example-org/toolkit'))).toEqual({
      owner: 'example-org',
      repo: 'toolkit',
      fullName: 'example-org/toolkit',
    });
    expect(repoOfPageUrl(at('/example-org/toolkit/issues'))).toBeNull();
    expect(repoOfPageUrl(at('/example-user?tab=stars'))).toBeNull();
    expect(repoOfPageUrl(undefined)).toBeNull();
  });

  it('gives the owner of an owner page, never the viewer', () => {
    expect(ownerOfPageUrl(at('/orgs/example-org/repositories'), VIEWER)).toBe('example-org');
    expect(ownerOfPageUrl(at('/example-org?tab=repositories'), VIEWER)).toBe('example-org');
    expect(ownerOfPageUrl(at('/example-user'), VIEWER)).toBeNull();
    expect(ownerOfPageUrl(at('/example-org/toolkit'), VIEWER)).toBeNull();
    expect(ownerOfPageUrl(undefined, VIEWER)).toBeNull();
  });
});

describe('pageKeyOf (the per-page hide)', () => {
  it('names each surface in lower case and gives null elsewhere', () => {
    expect(pageKeyOf({ kind: 'stars-tab', owner: 'Example-User' })).toBe('stars:example-user');
    expect(pageKeyOf({ kind: 'repos-tab', owner: 'example-user' })).toBe('repos:example-user');
    expect(pageKeyOf({ kind: 'repo-page', owner: 'Ex', repo: 'Tk', fullName: 'Ex/Tk' })).toBe(
      'repo:ex/tk',
    );
    expect(pageKeyOf({ kind: 'owner-page', owner: 'Example-Org', route: 'profile' })).toBe(
      'owner:example-org',
    );
    expect(pageKeyOf({ kind: 'other' })).toBeNull();
  });
});
