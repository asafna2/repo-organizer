// Security review M1 and T2.17: the build modes of wxt.config.ts. One explicit E2E mode (`pnpm e2e`)
// points the API at the local mock server, lets the extension pages connect to it, and writes to
// its own output directory; every other build keeps the pinned CSP of manifest-expectations.ts.

import { basename } from 'node:path';

export type BuildCommand = 'build' | 'serve';

export const E2E_MODE = 'e2e';

/** The E2E build's own output directory, never the release `.output/`. */
export const E2E_OUT_DIR = '.output-e2e';

/** Where tests/e2e/mock-github-server.ts listens; E2E builds only. */
export const E2E_API_BASE = 'http://127.0.0.1:43117';

const LOOPBACK_HOSTS: ReadonlySet<string> = new Set(['127.0.0.1', 'localhost', '[::1]']);

// D54, PRD 3.10: extension pages load scripts, styles, images and fonts from the extension only,
// connect only to the extension and the GitHub API, with no <base> and no form submissions. The
// MV3 extension_pages CSP also governs the service worker. manifest-expectations.ts pins the
// release string and `pnpm check:build` compares it with every release build.
const GITHUB_API_ORIGIN = 'https://api.github.com';
const CSP_BASE =
  "default-src 'self'; script-src 'self'; object-src 'self'; base-uri 'none'; form-action 'none'";

function isSet(raw: string | undefined): raw is string {
  return raw !== undefined && raw.trim() !== '';
}

/** The origin of an http base on a loopback host, without credentials; throws otherwise. */
function loopbackOrigin(raw: string): string {
  const url = URL.canParse(raw) ? new URL(raw) : null;
  const valid =
    url !== null &&
    url.protocol === 'http:' &&
    LOOPBACK_HOSTS.has(url.hostname) &&
    url.username === '' &&
    url.password === '';
  if (!valid) {
    throw new Error('In the e2e build WXT_GITHUB_API_BASE must be an http URL on a loopback host.');
  }
  return url.origin;
}

/**
 * The mock server origin the E2E build connects to, from WXT_GITHUB_API_BASE; null for every
 * other build. Throws when another build sets the variable (the dev server may keep it: it never
 * ships), and when the E2E build lacks it, so E2E never reaches the real GitHub.
 */
export function e2eConnectOrigin(
  mode: string,
  command: BuildCommand,
  raw: string | undefined,
): string | null {
  if (mode !== E2E_MODE) {
    if (isSet(raw) && command === 'build') {
      throw new Error(
        'WXT_GITHUB_API_BASE is allowed only in the e2e build mode (pnpm e2e); ' +
          'release builds always use https://api.github.com.',
      );
    }
    return null;
  }
  if (!isSet(raw)) {
    throw new Error('The e2e build needs WXT_GITHUB_API_BASE: build it with pnpm e2e.');
  }
  return loopbackOrigin(raw);
}

/**
 * Review L1: the e2e build writes only to its own directory, whatever command started it, so it
 * never lands next to the release builds in `.output/`.
 */
export function assertE2eOutput(mode: string, outBaseDir: string): void {
  if (mode === E2E_MODE && basename(outBaseDir) !== E2E_OUT_DIR) {
    throw new Error(`The e2e build writes only to ${E2E_OUT_DIR}: build it with pnpm e2e.`);
  }
}

/** Review L1: the e2e build carries the mock API base and CSP, so it is never zipped. */
export function assertNoE2eZip(mode: string): void {
  if (mode === E2E_MODE) {
    throw new Error('The e2e build is never zipped: it talks to the local mock server only.');
  }
}

/**
 * The extension pages CSP. Release builds: the pinned production policy. The E2E build: the mock
 * server instead of the GitHub API, so a stray request to the real API is refused. The dev
 * server also loads from its own origin, which WXT adds to script-src but not to font-src (the
 * fonts), style-src (Vite injects the CSS as <style> elements) or connect-src (the HMR socket).
 * Each directive appears once, because a repeated directive is ignored by the browser.
 */
export function extensionPagesCsp(command: BuildCommand, e2eOrigin: string | null): string {
  if (e2eOrigin !== null) {
    return `${CSP_BASE}; connect-src 'self' ${e2eOrigin}; font-src 'self'`;
  }
  if (command === 'serve') {
    return (
      `${CSP_BASE}; connect-src 'self' ${GITHUB_API_ORIGIN} http://localhost:* ws://localhost:*; ` +
      "style-src 'self' 'unsafe-inline'; font-src 'self' http://localhost:*"
    );
  }
  return `${CSP_BASE}; connect-src 'self' ${GITHUB_API_ORIGIN}; font-src 'self'`;
}
