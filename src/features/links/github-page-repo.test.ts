import { describe, expect, it } from 'vitest';
import { githubRepoOf } from './github-page-repo';

// Try-out 2026-11-12: the popup offers to save the repository of the page it was opened on: any
// page under github.com/<owner>/<repo>, with the content script's rules for owners (page-detect.ts):
// GitHub's own first segments (/settings, /orgs, /notifications, ...) are never an owner.

describe('githubRepoOf', () => {
  it('finds the repository of its page and of any page under it', () => {
    expect(githubRepoOf('https://github.com/example-org/atlas')).toEqual({
      owner: 'example-org',
      name: 'atlas',
      fullName: 'example-org/atlas',
    });
    expect(githubRepoOf('https://github.com/Example-Org/next.js/issues/12?q=1#top')).toEqual({
      owner: 'Example-Org',
      name: 'next.js',
      fullName: 'Example-Org/next.js',
    });
    expect(githubRepoOf('https://github.com/example-user/compass/tree/main/src')?.fullName).toBe(
      'example-user/compass',
    );
  });

  it.each([
    'https://github.com/settings/profile',
    'https://github.com/orgs/example-org/people',
    'https://github.com/notifications/beta',
    'https://github.com/marketplace/actions',
    'https://github.com/topics/maps',
    'https://github.com/example-org',
    'https://github.com/',
    'https://github.com/example-org/bad%20name',
    'https://gist.github.com/example-user/abc',
    'https://gitlab.com/example-org/atlas',
    'https://github.com.example.com/example-org/atlas',
    'not a url',
    // Code review L2: GitHub's own pages, never a repository.
    'https://github.com/advisories/GHSA-abcd-efgh-ijkl',
    'https://github.com/resources/articles',
    'https://github.com/user-attachments/assets/0f1e2d3c',
    'https://github.com/enterprises/example-enterprise',
    'https://github.com/education/students',
    'https://github.com/mobile/android',
    'https://github.com/nonprofit/apply',
    'https://github.com/open-source/stories',
    'https://github.com/partners/technology',
    'https://github.com/premium-support/plans',
    'https://github.com/git-guides/install-git',
    'https://github.com/showcases/machine-learning',
    // A clone URL's `.git` alone is no name.
    'https://github.com/example-org/.git',
  ])('gives null for %s', (url) => {
    expect(githubRepoOf(url)).toBeNull();
  });

  // Code review L2: a clone URL names its repository without `.git`.
  it('takes the .git of a clone URL off the name', () => {
    expect(githubRepoOf('https://github.com/example-org/atlas.git')).toEqual({
      owner: 'example-org',
      name: 'atlas',
      fullName: 'example-org/atlas',
    });
    expect(githubRepoOf('https://github.com/example-org/next.js.GIT')?.fullName).toBe(
      'example-org/next.js',
    );
  });
});
