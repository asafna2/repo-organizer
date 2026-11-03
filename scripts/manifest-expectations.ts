// What every built manifest must contain, per target: the extension pages CSP and each key that
// grants access (permissions, hosts, page resources, content scripts). scripts/build-checks.ts
// compares the built manifests with these values on every `pnpm build:all`, so a phase that adds
// a permission, a host or a content script updates this one file together with wxt.config.ts.
// An empty list means the key must be absent or empty in the built manifest.
export const BUILD_TARGETS = ['chrome-mv3', 'edge-mv3', 'firefox-mv3'] as const;

export type BuildTarget = (typeof BUILD_TARGETS)[number];

/**
 * D54, PRD 3.10: scripts, styles, images and fonts come from the extension only; connections go
 * only to the extension and the GitHub API (P2); no `<base>` and no form submissions. The dev CSP
 * in wxt.config.ts is written out separately and is never checked here (builds never ship it).
 */
export const EXTENSION_PAGES_CSP =
  "default-src 'self'; script-src 'self'; object-src 'self'; base-uri 'none'; " +
  "form-action 'none'; connect-src 'self' https://api.github.com; font-src 'self'";

// Security review L7: `externally_connectable` must stay absent. With `matches` for github.com it
// would give the page's own scripts a direct channel to the background.
export const PINNED_MANIFEST_KEYS = [
  'permissions',
  'host_permissions',
  'optional_permissions',
  'optional_host_permissions',
  'web_accessible_resources',
  'content_scripts',
  'externally_connectable',
] as const;

export type PinnedManifestKey = (typeof PINNED_MANIFEST_KEYS)[number];

export type ManifestExpectation = Readonly<Record<PinnedManifestKey, readonly unknown[]>> & {
  readonly extensionPagesCsp: string;
  /** T7.17 (D12): the toolbar action, compared as a whole when given. */
  readonly action?: Readonly<Record<string, string>>;
};

// Phase 2 (PRD 3.9): storage.local, IndexedDB quota headroom and alarms; the only host is the
// GitHub API. Still no optional grants, page resources or content scripts in any browser.
const PHASE_2: ManifestExpectation = {
  extensionPagesCsp: EXTENSION_PAGES_CSP,
  permissions: ['storage', 'unlimitedStorage', 'alarms'],
  host_permissions: ['https://api.github.com/*'],
  optional_permissions: [],
  optional_host_permissions: [],
  web_accessible_resources: [],
  content_scripts: [],
  externally_connectable: [],
};

// Phase 5 (PRD 3.6, A26): notifications is optional, asked for only when the user turns reminders
// on; without it the due count shows on the badge alone.
const PHASE_5: ManifestExpectation = { ...PHASE_2, optional_permissions: ['notifications'] };

// Phase 7 (PRD 3.1, 3.9, D26, D53): one content script on github.com only, and never on the
// settings, login, session and password reset pages (security review L7). The injected UI uses
// GitHub's font and Shadow DOM styles, so there are still no page resources. FR-17 (D12, D40):
// activeTab and contextMenus save the clicked tab as a link; never tabs, and no new host.
const PHASE_7: ManifestExpectation = {
  ...PHASE_5,
  permissions: [...PHASE_5.permissions, 'activeTab', 'contextMenus'],
  content_scripts: [
    {
      matches: ['https://github.com/*'],
      exclude_matches: [
        'https://github.com/settings/*',
        'https://github.com/login*',
        'https://github.com/session',
        'https://github.com/sessions/*',
        'https://github.com/password_reset*',
      ],
      js: ['content-scripts/github.js'],
    },
  ],
  // T7.17 (D12): the toolbar icon opens the popup; the background has no click listener.
  action: { default_title: '__MSG_actionTitle__', default_popup: 'popup.html' },
};

export const MANIFEST_EXPECTATIONS: Readonly<Record<BuildTarget, ManifestExpectation>> = {
  'chrome-mv3': PHASE_7,
  'edge-mv3': PHASE_7,
  'firefox-mv3': PHASE_7,
};
