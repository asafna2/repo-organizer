// T2.17, security review M1: `pnpm e2e` builds the Chrome extension in the e2e mode, pointed at the
// local mock server of tests/e2e, into its own output directory (.output-e2e/chrome-mv3), never
// the release .output/. Node 24 runs this TypeScript file directly (type stripping).
import { build } from 'wxt';
import { E2E_API_BASE, E2E_MODE, E2E_OUT_DIR } from './build-mode.ts';

// Vite reads WXT_* variables from the environment for the bundle, and wxt.config.ts reads the
// same variable for the CSP, so the base is set on this build process only.
// eslint-disable-next-line functional/immutable-data -- the environment of this build process.
process.env.WXT_GITHUB_API_BASE = E2E_API_BASE;

await build({
  browser: 'chrome',
  mode: E2E_MODE,
  outDir: E2E_OUT_DIR,
  outDirTemplate: '{{browser}}-mv{{manifestVersion}}',
});
