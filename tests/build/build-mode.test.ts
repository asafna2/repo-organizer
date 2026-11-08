// Security review M1 and T2.17: one explicit E2E build mode decides the API base, the extension
// pages CSP and the output directory. Release builds keep the pinned CSP and refuse the variable.
import { describe, expect, it } from 'vitest';
import {
  E2E_API_BASE,
  E2E_MODE,
  E2E_OUT_DIR,
  e2eConnectOrigin,
  extensionPagesCsp,
} from '../../scripts/build-mode.ts';
import { EXTENSION_PAGES_CSP } from '../../scripts/manifest-expectations.ts';

describe('e2eConnectOrigin', () => {
  it('is null for a release build without the variable', () => {
    expect(e2eConnectOrigin('production', 'build', undefined)).toBeNull();
    expect(e2eConnectOrigin('production', 'build', '')).toBeNull();
  });

  it.each(['production', 'development', 'staging'])(
    'throws when a %s build sets WXT_GITHUB_API_BASE',
    (mode) => {
      expect(() => e2eConnectOrigin(mode, 'build', 'http://127.0.0.1:43117')).toThrow(
        /only in the e2e build mode/,
      );
    },
  );

  it('lets the dev server keep the variable (it never ships)', () => {
    expect(e2eConnectOrigin('development', 'serve', 'http://localhost:4010')).toBeNull();
  });

  it('requires the variable in the e2e build, so it never talks to the real GitHub', () => {
    expect(() => e2eConnectOrigin(E2E_MODE, 'build', undefined)).toThrow(/needs/);
    expect(() => e2eConnectOrigin(E2E_MODE, 'build', ' ')).toThrow(/needs/);
  });

  it('returns the origin of an http loopback base in the e2e build', () => {
    expect(e2eConnectOrigin(E2E_MODE, 'build', 'http://127.0.0.1:43117/')).toBe(
      'http://127.0.0.1:43117',
    );
    expect(e2eConnectOrigin(E2E_MODE, 'build', 'http://localhost:4010/api')).toBe(
      'http://localhost:4010',
    );
    expect(e2eConnectOrigin(E2E_MODE, 'build', E2E_API_BASE)).toBe(E2E_API_BASE);
  });

  it.each([
    'https://api.github.com',
    'http://api.example.test',
    'http://user:secret@127.0.0.1:4010',
    'ftp://127.0.0.1:21',
    'not a url',
  ])('rejects %j as the e2e base', (raw) => {
    expect(() => e2eConnectOrigin(E2E_MODE, 'build', raw)).toThrow(/loopback/);
  });
});

describe('extensionPagesCsp', () => {
  it('is exactly the pinned production CSP for every release build', () => {
    expect(extensionPagesCsp('build', null)).toBe(EXTENSION_PAGES_CSP);
  });

  it('lets the e2e build connect to the mock server and nowhere else', () => {
    expect(extensionPagesCsp('build', 'http://127.0.0.1:43117')).toBe(
      "default-src 'self'; script-src 'self'; object-src 'self'; base-uri 'none'; " +
        "form-action 'none'; connect-src 'self' http://127.0.0.1:43117; font-src 'self'",
    );
  });

  it('adds the dev server origins only while serving', () => {
    const csp = extensionPagesCsp('serve', null);

    expect(csp).toContain("connect-src 'self' https://api.github.com http://localhost:*");
    expect(csp).toContain("style-src 'self' 'unsafe-inline'");
    expect(csp.split(';').filter((part) => part.trim().startsWith('connect-src'))).toHaveLength(1);
  });

  it('keeps E2E output out of the release output directory', () => {
    expect(E2E_OUT_DIR).toBe('.output-e2e');
    expect(E2E_MODE).toBe('e2e');
  });
});
