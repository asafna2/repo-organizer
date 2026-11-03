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
} from '../../scripts/build-checks.ts';
import { MANIFEST_EXPECTATIONS } from '../../scripts/manifest-expectations.ts';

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
    expect(checkBuild(outputDir)).toEqual([]);
  });

  it('report a target that was not built', () => {
    expect(checkTarget(outputDir, 'safari-mv3')).toEqual([
      expect.stringMatching(/^safari-mv3: no build output/),
    ]);
  });

  it('report a missing woff2 face and any other font format', () => {
    rmSync(join(outputDir, 'edge-mv3', 'assets', 'heebo-latin-700-normal-AbC123.woff2'));
    write('edge-mv3', 'assets/heebo-latin-400-normal-AbC123.woff', 'wOFF');

    expect(checkBuild(outputDir)).toEqual([
      'edge-mv3: no woff2 file for heebo-latin-700-normal',
      'edge-mv3: unexpected font file assets/heebo-latin-400-normal-AbC123.woff: ' +
        'only the woff2 faces of fonts.css ship',
    ]);
  });

  it('report a missing or wrong license', () => {
    rmSync(join(outputDir, 'firefox-mv3', 'licenses', 'Heebo-OFL.txt'));
    write('chrome-mv3', 'licenses/SpaceMono-OFL.txt', 'All rights reserved');

    expect(checkBuild(outputDir)).toEqual([
      'chrome-mv3: missing or wrong OFL license licenses/SpaceMono-OFL.txt',
      'firefox-mv3: missing or wrong OFL license licenses/Heebo-OFL.txt',
    ]);
  });

  it('report a CSP that differs or is missing', () => {
    writeManifest('chrome-mv3', "script-src 'self'; object-src 'self'");
    write('edge-mv3', 'manifest.json', JSON.stringify({ manifest_version: 3 }));

    expect(checkBuild(outputDir)).toEqual([
      expect.stringMatching(/^chrome-mv3: content_security_policy\.extension_pages is "script-src/),
      expect.stringMatching(/^edge-mv3: content_security_policy\.extension_pages is missing/),
    ]);
  });

  it('report a missing manifest', () => {
    rmSync(join(outputDir, 'firefox-mv3', 'manifest.json'));

    expect(checkBuild(outputDir)).toEqual(['firefox-mv3: no manifest.json']);
  });

  it('expect a CSP that allows the extension only, with font-src last', () => {
    const directives = EXTENSION_PAGES_CSP.split(';').map((directive) => directive.trim());

    expect(directives).toEqual(
      expect.arrayContaining([
        "default-src 'self'",
        "script-src 'self'",
        "object-src 'self'",
        "base-uri 'none'",
        "form-action 'none'",
      ]),
    );
    // The dev CSP in wxt.config.ts appends the dev server to the last directive.
    expect(directives.at(-1)).toBe("font-src 'self'");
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

    expect(checkBuild(outputDir)).toEqual([
      'chrome-mv3: permissions is ["tabs"], expected []',
      'chrome-mv3: host_permissions is ["https://example.invalid/*"], expected []',
      'edge-mv3: optional_permissions is ["notifications"], expected []',
      'edge-mv3: optional_host_permissions is ["<all_urls>"], expected []',
      expect.stringMatching(/^firefox-mv3: web_accessible_resources is \[\{"resources"/),
      expect.stringMatching(/^firefox-mv3: content_scripts is \[\{"matches"/),
    ]);
  });

  it('compare each target with its own expectations, in any order', () => {
    const expectations = {
      ...MANIFEST_EXPECTATIONS,
      'chrome-mv3': { ...MANIFEST_EXPECTATIONS['chrome-mv3'], permissions: ['storage', 'alarms'] },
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

    expect(checkBuild(outputDir)).toEqual([
      'chrome-mv3: dashboard.html mentions a Google font host',
      'firefox-mv3: assets/extra.css mentions a Google font host',
    ]);
  });

  it('report console.log in a production bundle', () => {
    write('edge-mv3', 'background.js', 'console.log("debug")');

    expect(checkBuild(outputDir)).toEqual(['edge-mv3: background.js calls console.log']);
  });
});
