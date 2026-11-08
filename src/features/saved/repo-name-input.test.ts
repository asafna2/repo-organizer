import { describe, expect, it } from 'vitest';
import { repoNameInputSchema } from './repo-name-input';

// T3.26: a repository to save is typed as owner/name or pasted as its link on github.com (any
// page of it). Anything else, another host, another scheme or a malformed name, is refused by Zod.

const ATLAS = { owner: 'example-org', name: 'atlas', fullName: 'example-org/atlas' };

describe('repoNameInputSchema', () => {
  it.each([
    'example-org/atlas',
    '  example-org/atlas  ',
    'https://github.com/example-org/atlas',
    'http://github.com/example-org/atlas/',
    'github.com/example-org/atlas',
    'www.github.com/example-org/atlas',
    'https://github.com/example-org/atlas.git',
    'https://github.com/example-org/atlas/tree/main/src?tab=readme#top',
    'HTTPS://GitHub.com/example-org/atlas',
  ])('reads %s', (input) => {
    expect(repoNameInputSchema.parse(input)).toEqual(ATLAS);
  });

  it('keeps dots, underscores and hyphens of a repository name', () => {
    expect(repoNameInputSchema.parse('example-user/my_tool.js-2').fullName).toBe(
      'example-user/my_tool.js-2',
    );
  });

  it.each([
    '',
    'atlas',
    'example-org/',
    '/atlas',
    'example-org/atlas/extra',
    'gitlab.com/example-org/atlas',
    'https://gitlab.com/example-org/atlas',
    'https://github.com.example.com/example-org/atlas',
    'https://notgithub.com/example-org/atlas',
    'javascript:alert(1)',
    'ftp://github.com/example-org/atlas',
    'https://github.com/example-org',
    '-bad/atlas',
    'bad-/atlas',
    'example org/atlas',
    'example-org/..',
    `${'a'.repeat(40)}/atlas`,
  ])('refuses %s', (input) => {
    expect(repoNameInputSchema.safeParse(input).success).toBe(false);
  });
});
