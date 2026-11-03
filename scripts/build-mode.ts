// Security review M1 and T2.17: the build modes of wxt.config.ts. One explicit E2E mode (`pnpm e2e`)
// points the API at the local mock server, lets the extension pages connect to it, and writes to
// its own output directory; every other build keeps the pinned CSP of manifest-expectations.ts.

export type BuildCommand = 'build' | 'serve';

export const E2E_MODE = 'e2e';

/** The E2E build's own output directory, never the release `.output/`. */
export const E2E_OUT_DIR = '.output-e2e';

/** Where tests/e2e/mock-github-server.ts listens; E2E builds only. */
export const E2E_API_BASE = 'http://127.0.0.1:43117';

export function e2eConnectOrigin(
  mode: string,
  command: BuildCommand,
  raw: string | undefined,
): string | null {
  throw new Error(`not implemented: ${mode} ${command} ${typeof raw}`);
}

export function extensionPagesCsp(command: BuildCommand, e2eOrigin: string | null): string {
  throw new Error(`not implemented: ${command} ${typeof e2eOrigin}`);
}
