// What every built manifest must contain, per target: the extension pages CSP and each key that
// grants access (permissions, hosts, page resources, content scripts). scripts/build-checks.ts
// compares the built manifests with these values on every `pnpm build:all`, so a phase that adds
// a permission, a host or a content script updates this one file together with wxt.config.ts.
// An empty list means the key must be absent or empty in the built manifest.
export const BUILD_TARGETS = ['chrome-mv3', 'edge-mv3', 'firefox-mv3'] as const;

export type BuildTarget = (typeof BUILD_TARGETS)[number];

/**
 * D54, PRD 3.10: scripts, styles, images, fonts and connections come from the extension only;
 * no `<base>` and no form submissions. font-src stays last: the dev CSP in wxt.config.ts adds
 * the dev server to it.
 */
export const EXTENSION_PAGES_CSP =
  "default-src 'self'; script-src 'self'; object-src 'self'; base-uri 'none'; " +
  "form-action 'none'; font-src 'self'";

export const PINNED_MANIFEST_KEYS = [
  'permissions',
  'host_permissions',
  'optional_permissions',
  'optional_host_permissions',
  'web_accessible_resources',
  'content_scripts',
] as const;

export type PinnedManifestKey = (typeof PINNED_MANIFEST_KEYS)[number];

export type ManifestExpectation = Readonly<Record<PinnedManifestKey, readonly unknown[]>> & {
  readonly extensionPagesCsp: string;
};

// Phase 1: no permissions, hosts, page resources or content scripts in any browser.
const PHASE_1: ManifestExpectation = {
  extensionPagesCsp: EXTENSION_PAGES_CSP,
  permissions: [],
  host_permissions: [],
  optional_permissions: [],
  optional_host_permissions: [],
  web_accessible_resources: [],
  content_scripts: [],
};

export const MANIFEST_EXPECTATIONS: Readonly<Record<BuildTarget, ManifestExpectation>> = {
  'chrome-mv3': PHASE_1,
  'edge-mv3': PHASE_1,
  'firefox-mv3': PHASE_1,
};
