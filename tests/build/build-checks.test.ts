// The build checks of T1.18 on synthetic outputs: a complete build passes, and every kind of
// problem the checks look for is reported for the target where it occurs.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  BUILD_TARGETS,
  checkBuild,
  checkTarget,
  EXTENSION_PAGES_CSP,
  FONT_FACES,
  FONT_LICENSES,
  NEW_LOOK_FONT_BUDGET,
  NEW_LOOK_FONT_FACES,
} from '../../scripts/build-checks.ts';
import {
  MANIFEST_EXPECTATIONS,
  type ManifestExpectation,
} from '../../scripts/manifest-expectations.ts';

// The checks are tested against fixed expectations with no grants, so these tests do not change
// when a phase adds a permission. The real expectations are pinned in their own test below.
const NO_GRANTS: ManifestExpectation = {
  extensionPagesCsp: EXTENSION_PAGES_CSP,
  permissions: [],
  host_permissions: [],
  optional_permissions: [],
  optional_host_permissions: [],
  web_accessible_resources: [],
  content_scripts: [],
  externally_connectable: [],
};
const BARE = { 'chrome-mv3': NO_GRANTS, 'edge-mv3': NO_GRANTS, 'firefox-mv3': NO_GRANTS };

function check(): readonly string[] {
  return checkBuild(outputDir, BUILD_TARGETS, BARE);
}

let outputDir = '';

function write(target: string, file: string, contents: string): void {
  const path = join(outputDir, target, file);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, contents);
}

function writeManifest(
  target: string,
  csp: unknown,
  extra: Readonly<Record<string, unknown>> = {},
): void {
  write(
    target,
    'manifest.json',
    JSON.stringify({
      manifest_version: 3,
      content_security_policy: { extension_pages: csp },
      ...extra,
    }),
  );
}

function writeCompleteTarget(target: string): void {
  writeManifest(target, EXTENSION_PAGES_CSP);
  FONT_FACES.forEach((face) => {
    write(target, `assets/${face}-AbC123.woff2`, 'wOF2');
  });
  FONT_LICENSES.forEach((license) => {
    write(target, license, 'SIL Open Font License, Version 1.1');
  });
  write(target, 'chunks/dashboard-AbC123.js', 'console.error("kept for errors");');
  write(target, 'assets/dashboard-AbC123.css', '@font-face{src:url(/assets/x.woff2)}');
}

beforeEach(() => {
  outputDir = mkdtempSync(join(tmpdir(), 'repo-organizer-build-'));
  BUILD_TARGETS.forEach(writeCompleteTarget);
});

afterEach(() => {
  rmSync(outputDir, { recursive: true, force: true });
});

describe('build checks', () => {
  it('pass for a complete build of chrome, edge and firefox', () => {
    expect(check()).toEqual([]);
  });

  it('report a target that was not built', () => {
    expect(checkTarget(outputDir, 'safari-mv3')).toEqual([
      expect.stringMatching(/^safari-mv3: no build output/),
    ]);
  });

  it('report a missing woff2 face and any other font format', () => {
    rmSync(join(outputDir, 'edge-mv3', 'assets', 'heebo-latin-700-normal-AbC123.woff2'));
    write('edge-mv3', 'assets/heebo-latin-400-normal-AbC123.woff', 'wOFF');

    expect(check()).toEqual([
      'edge-mv3: no woff2 file for heebo-latin-700-normal',
      'edge-mv3: unexpected font file assets/heebo-latin-400-normal-AbC123.woff: ' +
        'only the woff2 faces of fonts.css and new-look-fonts.css ship',
    ]);
  });

  it('report a missing or wrong license', () => {
    rmSync(join(outputDir, 'firefox-mv3', 'licenses', 'Heebo-OFL.txt'));
    write('chrome-mv3', 'licenses/SpaceMono-OFL.txt', 'All rights reserved');

    expect(check()).toEqual([
      'chrome-mv3: missing or wrong OFL license licenses/SpaceMono-OFL.txt',
      'firefox-mv3: missing or wrong OFL license licenses/Heebo-OFL.txt',
    ]);
  });

  // D64 (N5): the fonts of the new look stay small: three variable faces within one budget.
  it('report the fonts of the new look over their size budget', () => {
    expect(NEW_LOOK_FONT_FACES).toEqual([
      'rubik-hebrew-wght-normal',
      'rubik-latin-wght-normal',
      'space-grotesk-latin-wght-normal',
    ]);
    expect(NEW_LOOK_FONT_FACES.every((face) => FONT_FACES.includes(face))).toBe(true);
    write(
      'chrome-mv3',
      'assets/rubik-latin-wght-normal-AbC123.woff2',
      'x'.repeat(NEW_LOOK_FONT_BUDGET),
    );

    expect(check()).toEqual([
      `chrome-mv3: the new look fonts take ${String(NEW_LOOK_FONT_BUDGET + 8)} bytes, ` +
        `over their budget of ${String(NEW_LOOK_FONT_BUDGET)}`,
    ]);
  });

  it('report a CSP that differs or is missing', () => {
    writeManifest('chrome-mv3', "script-src 'self'; object-src 'self'");
    write('edge-mv3', 'manifest.json', JSON.stringify({ manifest_version: 3 }));

    expect(check()).toEqual([
      expect.stringMatching(/^chrome-mv3: content_security_policy\.extension_pages is "script-src/),
      expect.stringMatching(/^edge-mv3: content_security_policy\.extension_pages is missing/),
    ]);
  });

  it('report a missing manifest', () => {
    rmSync(join(outputDir, 'firefox-mv3', 'manifest.json'));

    expect(check()).toEqual(['firefox-mv3: no manifest.json']);
  });

  it('expect a CSP that allows the extension only, plus connections to the GitHub API', () => {
    const directives = EXTENSION_PAGES_CSP.split(';').map((directive) => directive.trim());

    expect(directives).toEqual([
      "default-src 'self'",
      "script-src 'self'",
      "object-src 'self'",
      "base-uri 'none'",
      "form-action 'none'",
      "connect-src 'self' https://api.github.com",
      "font-src 'self'",
    ]);
  });

  it('pin the phase 7 grants in every browser: the github.com content script and no page resources', () => {
    BUILD_TARGETS.forEach((target) => {
      const expected = MANIFEST_EXPECTATIONS[target];

      expect(expected.extensionPagesCsp).toBe(EXTENSION_PAGES_CSP);
      // P7 (FR-17, D12, D40): activeTab and contextMenus for the tab capture, never tabs.
      expect(expected.permissions).toEqual([
        'storage',
        'unlimitedStorage',
        'alarms',
        'activeTab',
        'contextMenus',
      ]);
      expect(expected.host_permissions).toEqual(['https://api.github.com/*']);
      // PRD 3.6, A26: asked for only when the user turns reminders on; the badge works without.
      expect(expected.optional_permissions).toEqual(['notifications']);
      expect(expected.optional_host_permissions).toEqual([]);
      // D53: the injected UI uses GitHub's font and Shadow DOM styles, so no page resources.
      expect(expected.web_accessible_resources).toEqual([]);
      // T7.10, D26: one content script on github.com only. Security review L7: never on the
      // pages that show a new token or take a password or a second factor.
      expect(expected.content_scripts).toEqual([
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
      ]);
      // Security review L7: no web page may message the background directly.
      expect(expected.externally_connectable).toEqual([]);
      // T7.17 (D12): the toolbar icon opens the popup, with its title.
      expect(expected.action).toEqual({
        default_title: '__MSG_actionTitle__',
        default_popup: 'popup.html',
      });
    });
  });

  // T7.17: a build without the popup would leave the icon doing nothing (the click listener of
  // the background is gone), so a missing or different action is reported.
  it('report an action that is not the expected one', () => {
    const action = { default_title: '__MSG_actionTitle__', default_popup: 'popup.html' };
    const expectations = { ...BARE, 'chrome-mv3': { ...NO_GRANTS, action } };
    writeManifest('chrome-mv3', EXTENSION_PAGES_CSP, { action });

    expect(checkBuild(outputDir, ['chrome-mv3'], expectations)).toEqual([]);

    writeManifest('chrome-mv3', EXTENSION_PAGES_CSP, {
      action: { default_title: '__MSG_actionTitle__' },
    });

    expect(checkBuild(outputDir, ['chrome-mv3'], expectations)).toEqual([
      'chrome-mv3: action is {"default_title":"__MSG_actionTitle__"}, ' +
        'expected {"default_title":"__MSG_actionTitle__","default_popup":"popup.html"}',
    ]);
  });

  describe('the content script bundles (PRD 3.10: the token stays out of github.com)', () => {
    const CONTENT = { matches: ['https://github.com/*'], js: ['content-scripts/github.js'] };
    const WITH_CONTENT = { ...NO_GRANTS, content_scripts: [CONTENT] };
    const EXPECT_CONTENT = {
      'chrome-mv3': WITH_CONTENT,
      'edge-mv3': WITH_CONTENT,
      'firefox-mv3': WITH_CONTENT,
    };

    function writeContentScript(target: string, file: string, code: string): void {
      writeManifest(target, EXTENSION_PAGES_CSP, { content_scripts: [CONTENT] });
      write(target, file, code);
    }

    function checkContent(): readonly string[] {
      return checkBuild(outputDir, BUILD_TARGETS, EXPECT_CONTENT);
    }

    beforeEach(() => {
      BUILD_TARGETS.forEach((target) => {
        writeContentScript(
          target,
          'content-scripts/github.js',
          '(()=>{const t="errors.auth.tokenFormat"})();',
        );
      });
    });

    it('pass a content script without auth code, also with auth words in message keys', () => {
      expect(checkContent()).toEqual([]);
    });

    it('leave a lower-case authorization, as in a list of keys the logger redacts, alone', () => {
      writeContentScript(
        'chrome-mv3',
        'content-scripts/github.js',
        'const r=["authorization","auth.tokenFormat"],u="https://github.com/x";',
      );

      expect(checkContent()).toEqual([]);
    });

    it.each([
      ['the token storage key', 'const k=`auth.token`;'],
      ['the profile storage key', 'chrome.storage.local.get("auth.profile")'],
      ['the Lists token key', "get('auth.listsToken')"],
      ['the obfuscation additional data', 'new TextEncoder().encode(`auth.token:v1`)'],
      ['the obfuscation key entry', 'db.meta.get("obfuscationKey")'],
      ['the old obfuscation key', 'remove(["crypto.obfuscationKey"])'],
      ['an Authorization template', 'h={Authorization:`Bearer ${e}`}'],
      ['an Authorization concatenation', 'h={Authorization:"Bearer "+e}'],
      // Security review L2: a renamed key, another header scheme, and the API host.
      ['a later version of the token key', 'get("auth.token:v2")'],
      ['a token key with a template version', 'k=`auth.token:${v}`'],
      ['an Authorization header of the token scheme', 'h={Authorization:["token",t].join(" ")}'],
      ['the API host', 'fetch("https://api.github.com/user")'],
    ])('report %s in a content script bundle', (_label, code) => {
      writeContentScript('edge-mv3', 'content-scripts/github.js', code);

      expect(checkContent()).toEqual([
        expect.stringMatching(
          /^edge-mv3: content-scripts\/github\.js carries auth code \(.+\); the content script must never reach the token$/,
        ),
      ]);
    });

    it('check every file under content-scripts, also one the manifest does not list', () => {
      write('chrome-mv3', 'content-scripts/extra.js', 'x=`auth.token`');

      expect(checkContent()).toEqual([
        expect.stringMatching(/^chrome-mv3: content-scripts\/extra\.js carries auth code/),
      ]);
    });

    it('check a listed content script outside content-scripts too, and leave other bundles alone', () => {
      writeManifest('firefox-mv3', EXTENSION_PAGES_CSP, {
        content_scripts: [{ ...CONTENT, js: ['github-content.js'] }],
      });
      write('firefox-mv3', 'github-content.js', 'x=`auth.token`');
      write('firefox-mv3', 'background.js', 'x=`auth.token`;h=`Bearer ${t}`');

      expect(
        checkBuild(outputDir, BUILD_TARGETS, {
          ...EXPECT_CONTENT,
          'firefox-mv3': {
            ...NO_GRANTS,
            content_scripts: [{ ...CONTENT, js: ['github-content.js'] }],
          },
        }),
      ).toEqual([expect.stringMatching(/^firefox-mv3: github-content\.js carries auth code/)]);
    });
  });

  it('report a permission, host, page resource or content script nobody expects', () => {
    writeManifest('chrome-mv3', EXTENSION_PAGES_CSP, {
      permissions: ['tabs'],
      host_permissions: ['https://example.invalid/*'],
    });
    writeManifest('edge-mv3', EXTENSION_PAGES_CSP, {
      optional_permissions: ['notifications'],
      optional_host_permissions: ['<all_urls>'],
    });
    writeManifest('firefox-mv3', EXTENSION_PAGES_CSP, {
      web_accessible_resources: [{ resources: ['x.css'], matches: ['<all_urls>'] }],
      content_scripts: [{ matches: ['https://example.invalid/*'], js: ['x.js'] }],
    });

    expect(check()).toEqual([
      'chrome-mv3: permissions is ["tabs"], expected []',
      'chrome-mv3: host_permissions is ["https://example.invalid/*"], expected []',
      'edge-mv3: optional_permissions is ["notifications"], expected []',
      'edge-mv3: optional_host_permissions is ["<all_urls>"], expected []',
      expect.stringMatching(/^firefox-mv3: web_accessible_resources is \[\{"resources"/),
      expect.stringMatching(/^firefox-mv3: content_scripts is \[\{"matches"/),
    ]);
  });

  // Security review L7: matches: ['https://github.com/*'] here would give page scripts a channel.
  it('report an externally_connectable key nobody expects', () => {
    writeManifest('edge-mv3', EXTENSION_PAGES_CSP, {
      externally_connectable: { matches: ['https://github.com/*'] },
    });

    expect(check()).toEqual([
      'edge-mv3: externally_connectable is {"matches":["https://github.com/*"]}, expected []',
    ]);
  });

  it('compare each target with its own expectations, in any order', () => {
    const expectations = {
      ...BARE,
      'chrome-mv3': { ...NO_GRANTS, permissions: ['storage', 'alarms'] },
    };
    writeManifest('chrome-mv3', EXTENSION_PAGES_CSP, { permissions: ['alarms', 'storage'] });

    expect(checkBuild(outputDir, BUILD_TARGETS, expectations)).toEqual([]);

    writeManifest('chrome-mv3', EXTENSION_PAGES_CSP, { permissions: ['storage'] });
    writeManifest('edge-mv3', EXTENSION_PAGES_CSP, { permissions: ['storage'] });

    expect(checkBuild(outputDir, BUILD_TARGETS, expectations)).toEqual([
      'chrome-mv3: permissions is ["storage"], expected ["storage","alarms"]',
      'edge-mv3: permissions is ["storage"], expected []',
    ]);
  });

  it('report a built target that has no expectations', () => {
    writeCompleteTarget('opera-mv3');

    expect(checkTarget(outputDir, 'opera-mv3')).toEqual([
      'opera-mv3: no manifest expectations for this target in scripts/manifest-expectations.ts',
    ]);
  });

  it('report a Google font host in any text file', () => {
    write('chrome-mv3', 'dashboard.html', '<link href="https://fonts.googleapis.com/css2">');
    write('firefox-mv3', 'assets/extra.css', '@import url(//fonts.gstatic.com/x.woff2);');

    expect(check()).toEqual([
      'chrome-mv3: dashboard.html mentions a Google font host',
      'firefox-mv3: assets/extra.css mentions a Google font host',
    ]);
  });

  it('report console.log in a production bundle', () => {
    write('edge-mv3', 'background.js', 'console.log("debug")');

    expect(check()).toEqual(['edge-mv3: background.js calls console.log']);
  });

  // Security review M1: E2E builds point the API at a local mock server; a release bundle that
  // names a loopback URL could send the token there in cleartext.
  it('report a loopback URL in a release bundle', () => {
    write('chrome-mv3', 'background.js', 'const base="http://127.0.0.1:43117";');
    write('edge-mv3', 'chunks/a-AbC123.js', 'fetch(`http://localhost:4010/user`)');
    write('firefox-mv3', 'chunks/b-AbC123.js', "const url = 'http://[::1]:8080/';");

    expect(check()).toEqual([
      'chrome-mv3: background.js names the loopback URL http://127.0.0.1; ' +
        'release builds talk to https://api.github.com only',
      'edge-mv3: chunks/a-AbC123.js names the loopback URL http://localhost; ' +
        'release builds talk to https://api.github.com only',
      'firefox-mv3: chunks/b-AbC123.js names the loopback URL http://[::1]; ' +
        'release builds talk to https://api.github.com only',
    ]);
  });

  // Review L1: URL parsing turns these spellings into a loopback host as well.
  it.each([
    'http://127.1:4010/user',
    'http://0x7f000001/',
    'http://2130706433/',
    'http://127.0.0.2:4010',
    'http://[0:0:0:0:0:0:0:1]:8080/',
    'http://api.localhost:4010',
    'http://0.0.0.0:8080',
  ])('report the loopback spelling %s in a release bundle', (url) => {
    write('chrome-mv3', 'background.js', `const base=${JSON.stringify(url)};`);

    expect(check()).toEqual([
      expect.stringMatching(/^chrome-mv3: background\.js names the loopback URL http:\/\//),
    ]);
  });

  it('leave the bare word localhost alone, as in the regular expressions of Dexie', () => {
    write('chrome-mv3', 'chunks/dexie-AbC123.js', 'const re=/^(localhost|127\\.0\\.0\\.1)$/;');
    write(
      'edge-mv3',
      'chunks/c-AbC123.js',
      '"http://localhost.example.test/" + "https://localhost"',
    );

    expect(check()).toEqual([]);
  });
});
