// Review L1: the separate output directory of the e2e build was enforced only by
// scripts/build-e2e.ts. `wxt build --mode e2e` wrote next to the release builds, and
// `wxt zip --mode e2e` packed a zip named like a release, with the e2e CSP and the mock API base.
// The hooks of wxt.config.ts now refuse both. The grants of the manifest it writes are pinned
// too; scripts/manifest-expectations.ts checks the built manifests against the same values.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { E2E_API_BASE } from '../../scripts/build-mode.ts';
import config from '../../wxt.config.ts';

/** The manifest wxt.config.ts writes for a build of `browser` in `mode`. */
async function manifestOf(browser: string, mode: string) {
  const manifest = config.manifest;
  if (typeof manifest !== 'function') {
    throw new Error('wxt.config.ts has no manifest function.');
  }
  return manifest({ browser, command: 'build', mode, manifestVersion: 3 });
}

/** The manifest wxt.config.ts writes for a release build of `browser`. */
function releaseManifest(browser: string) {
  return manifestOf(browser, 'production');
}

afterEach(() => {
  vi.unstubAllEnvs();
});

type HookName = 'config:resolved' | 'zip:start';

/** A hook of the config by its flat name (NestedHooks has no index signature for it). */
function hook(name: HookName): (wxt: never) => unknown {
  const hooks: object = config.hooks ?? {};
  const found: unknown = Object.getOwnPropertyDescriptor(hooks, name)?.value;
  if (typeof found !== 'function') {
    throw new Error(`wxt.config.ts has no ${name} hook.`);
  }
  return found as (wxt: never) => unknown;
}

/** The part of the resolved WXT instance the hooks read. */
function wxt(mode: string, outBaseDir: string): never {
  return { config: { mode, outBaseDir } } as never;
}

describe('the hooks of wxt.config.ts', () => {
  it('refuse an e2e build outside .output-e2e', () => {
    const resolved = hook('config:resolved');

    expect(() => resolved(wxt('e2e', '/repo/.output'))).toThrow(/\.output-e2e/);
    expect(() => resolved(wxt('e2e', '/repo/.output-e2e'))).not.toThrow();
    expect(() => resolved(wxt('production', '/repo/.output'))).not.toThrow();
  });

  it('refuse to zip an e2e build, and let a release build zip', () => {
    const zipping = hook('zip:start');

    expect(() => zipping(wxt('e2e', '/repo/.output-e2e'))).toThrow(/never zipped/);
    expect(() => zipping(wxt('production', '/repo/.output'))).not.toThrow();
  });
});

describe('the manifest of wxt.config.ts', () => {
  it('asks for notifications only as an optional permission, in every browser (P5)', async () => {
    for (const browser of ['chrome', 'edge', 'firefox']) {
      const manifest = await releaseManifest(browser);

      expect(manifest.optional_permissions).toEqual(['notifications']);
    }
  });

  // P7 (FR-17, D12, D40): activeTab and contextMenus for the tab capture; never tabs, and no new
  // host: link targets are never fetched.
  it('asks for activeTab and contextMenus, never tabs or a new host (P7)', async () => {
    for (const browser of ['chrome', 'edge', 'firefox']) {
      const manifest = await releaseManifest(browser);

      expect(manifest.permissions).toEqual([
        'storage',
        'unlimitedStorage',
        'alarms',
        'activeTab',
        'contextMenus',
      ]);
      expect(manifest.permissions).not.toContain('tabs');
      expect(manifest.host_permissions).toEqual(['https://api.github.com/*']);
    }
  });

  // D62: a host permission lets the extension read the headers GitHub keeps from CORS, the
  // token's expiry among them. The e2e build has the local mock as a host too, so its specs read
  // them as a release build reads api.github.com's.
  it('adds the local mock as a host in the e2e build only', async () => {
    vi.stubEnv('WXT_GITHUB_API_BASE', E2E_API_BASE);

    const manifest = await manifestOf('chrome', 'e2e');

    expect(manifest.host_permissions).toEqual(['https://api.github.com/*', `${E2E_API_BASE}/*`]);
  });
});
