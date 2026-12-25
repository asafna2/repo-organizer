// The owner import messages take a login of ASCII letters, digits and hyphens. Security review
// LOW-1 (final audit of D63): with the `u` flag a case-insensitive [a-z] also matches U+017F
// (long s) and U+212A (Kelvin sign), so the rule spells both cases out.
import { describe, expect, it } from 'vitest';
import { ownerMessages } from './protocol-owners';

const listRepos = ownerMessages['owner/listRepos'].request;

describe('owner/listRepos request', () => {
  it.each(['example-team', 'Example-Team', 'a'])('accepts the login %s', (login) => {
    expect(listRepos.safeParse({ login, page: 1 }).success).toBe(true);
  });

  it.each(['\u017Ftar', '\u212Aelvin', 'team\u017F', '-team', 'team-'])(
    'refuses the login %j',
    (login) => {
      expect(listRepos.safeParse({ login, page: 1 }).success).toBe(false);
    },
  );
});
