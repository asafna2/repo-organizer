// Security review LOW-3 (D63): the fork link on an original's page is drawn only for a name of
// GitHub's shape, the owner by the login rule and the repository by 1 to 100 of [A-Za-z0-9._-],
// never "." or "..". Any other name is sent without its link, and drawing it never throws.
// Security review LOW-1 (final audit): the owner is ASCII only. With the `u` flag, a
// case-insensitive [a-z] also matches U+017F (long s) and U+212A (Kelvin sign), which fold to s and
// k, so the rule spells both cases out instead.
import { describe, expect, it } from 'vitest';
import {
  githubFullNameSchema,
  githubRepoAddress,
  isGitHubFullName,
  loginSchema,
} from './github-names';

const LONG_NAME = 'a'.repeat(100);
const LONG_S = '\u017F';
const KELVIN = '\u212A';

describe('loginSchema', () => {
  it.each(['example-user', 'Example-User', 'a', 'user42', 'A1-b2'])('accepts %s', (login) => {
    expect(loginSchema.safeParse(login).success).toBe(true);
  });

  it.each([`${LONG_S}tar`, `${KELVIN}elvin`, `user${LONG_S}`, 'us\u0130r', 'user\u0661'])(
    'refuses %j, a letter or digit outside ASCII',
    (login) => {
      expect(loginSchema.safeParse(login).success).toBe(false);
    },
  );
});

describe('isGitHubFullName', () => {
  it.each([
    'example-user/tool',
    'Example-User/Tool.js',
    'a/b',
    'example-org/_private-fork.v2',
    `example-user/${LONG_NAME}`,
    `${'a'.repeat(39)}/tool`,
  ])('accepts %s', (name) => {
    expect(isGitHubFullName(name)).toBe(true);
    expect(githubFullNameSchema.safeParse(name).success).toBe(true);
  });

  it.each([
    'example-user/.',
    'example-user/..',
    'example-user/',
    '/tool',
    'example-user',
    'example-user/tool/extra',
    '-example/tool',
    'example-/tool',
    'exa--mple/tool',
    'example-user/to ol',
    'example-user/to%2Fol',
    'example-user/tool\uD800',
    'example-user/כלי',
    `example-user/${LONG_NAME}a`,
    `${'a'.repeat(40)}/tool`,
    `${LONG_S}tar/tool`,
    `${KELVIN}elvin/tool`,
  ])('refuses %j', (name) => {
    expect(isGitHubFullName(name)).toBe(false);
    expect(githubFullNameSchema.safeParse(name).success).toBe(false);
  });
});

describe('githubRepoAddress', () => {
  it('gives the github.com address of a name of the shape', () => {
    expect(githubRepoAddress('example-user/tool.js')).toBe(
      'https://github.com/example-user/tool.js',
    );
  });

  it('gives null, without throwing, for any other name', () => {
    expect(githubRepoAddress('example-user/tool\uD800')).toBeNull();
    expect(githubRepoAddress('example-user/..')).toBeNull();
  });
});
