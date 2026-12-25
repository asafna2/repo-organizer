// The names GitHub gives accounts and repositories (repo-name.ts). Security review LOW-1 (final
// audit of D63): a login is ASCII only. With the `u` flag a case-insensitive [a-z] also matches
// U+017F (long s) and U+212A (Kelvin sign), so the rule spells both cases out.
import { describe, expect, it } from 'vitest';
import { LOGIN, isRepoName, splitRepoFullName } from './repo-name';

const LONG_S = '\u017F';
const KELVIN = '\u212A';

describe('LOGIN', () => {
  it.each(['example-user', 'Example-User', 'a', 'user42', 'a'.repeat(39)])(
    'accepts %s',
    (login) => {
      expect(LOGIN.test(login)).toBe(true);
    },
  );

  it.each([
    `${LONG_S}tar`,
    `${KELVIN}elvin`,
    `user${LONG_S}`,
    'us\u0130r',
    '-user',
    'user-',
    'us--er',
    'a'.repeat(40),
  ])('refuses %j', (login) => {
    expect(LOGIN.test(login)).toBe(false);
  });
});

describe('splitRepoFullName', () => {
  it('splits a name of GitHub shape', () => {
    expect(splitRepoFullName('Example-User/tool.js')).toEqual({
      owner: 'Example-User',
      name: 'tool.js',
    });
  });

  it.each([`${LONG_S}tar/tool`, `${KELVIN}elvin/tool`, 'example-user/..', 'a/b/c'])(
    'refuses %j',
    (fullName) => {
      expect(splitRepoFullName(fullName)).toBeNull();
    },
  );

  it('keeps the repository name rule', () => {
    expect(isRepoName('tool_v2.js')).toBe(true);
    expect(isRepoName('.')).toBe(false);
  });
});
