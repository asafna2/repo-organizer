// @vitest-environment jsdom
// T7.27 (D53, A42): the injected UI follows GitHub's color mode, read from the attributes GitHub
// puts on <html>, not the extension's theme setting. "auto" follows prefers-color-scheme, a
// change at run time applies without a reload, and missing attributes fall back to
// prefers-color-scheme and report a diagnostic.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { githubDomDocument } from '../../../tests/fixtures/github-dom';
import {
  readGitHubColorMode,
  watchGitHubColorMode,
  type ColorSchemeQuery,
} from './github-color-mode';

function scheme(dark: boolean) {
  let listener: (() => void) | null = null;
  const query: ColorSchemeQuery = {
    get matches() {
      return dark;
    },
    addEventListener: (_type, next) => {
      listener = next;
    },
    removeEventListener: () => {
      listener = null;
    },
  };
  return {
    query,
    flip: () => {
      dark = !dark;
      listener?.();
    },
    listening: () => listener !== null,
  };
}

function htmlOf(fixture: 'color-mode-light' | 'color-mode-dark' | 'color-mode-auto'): HTMLElement {
  return githubDomDocument(fixture).documentElement;
}

afterEach(() => {
  document.documentElement.removeAttribute('data-color-mode');
});

describe('readGitHubColorMode on the fixtures', () => {
  it.each([
    ['color-mode-light', false, { mode: 'light', setting: 'light' }],
    ['color-mode-light', true, { mode: 'light', setting: 'light' }],
    ['color-mode-dark', false, { mode: 'dark', setting: 'dark' }],
    ['color-mode-auto', false, { mode: 'light', setting: 'auto' }],
    ['color-mode-auto', true, { mode: 'dark', setting: 'auto' }],
  ] as const)('reads %s with a dark system %s', (fixture, dark, expected) => {
    expect(readGitHubColorMode(htmlOf(fixture), scheme(dark).query)).toEqual(expected);
  });

  it('falls back to the system for missing or unknown attributes', () => {
    const bare = document.createElement('html');
    const odd = document.createElement('html');
    odd.setAttribute('data-color-mode', 'sepia');

    expect(readGitHubColorMode(bare, scheme(true).query)).toEqual({ mode: 'dark', setting: null });
    expect(readGitHubColorMode(odd, scheme(false).query)).toEqual({ mode: 'light', setting: null });
  });

  // UI review L13: GitHub lets the day theme be dark and the night theme light, so the mode is the
  // active theme's: data-light-theme or data-dark-theme, chosen by the setting or, in auto, by the
  // system scheme. A theme name that is neither leaves the side the setting picked.
  it.each([
    ['auto', 'dark_dimmed', 'dark', false, 'dark'],
    ['auto', 'light', 'light_high_contrast', true, 'light'],
    ['light', 'dark_high_contrast', 'dark', false, 'dark'],
    ['dark', 'light', 'sepia', false, 'dark'],
  ] as const)(
    'reads %s with day theme %s and night theme %s (dark system %s) as %s',
    (setting, day, night, dark, mode) => {
      const root = document.createElement('html');
      root.setAttribute('data-color-mode', setting);
      root.setAttribute('data-light-theme', day);
      root.setAttribute('data-dark-theme', night);

      expect(readGitHubColorMode(root, scheme(dark).query)).toEqual({ mode, setting });
    },
  );
});

describe('watchGitHubColorMode', () => {
  it('reports the mode at once and again when GitHub switches it at run time', async () => {
    const root = document.documentElement;
    root.setAttribute('data-color-mode', 'light');
    const onMode = vi.fn();
    const stop = watchGitHubColorMode(onMode, { root, scheme: scheme(true).query });

    root.setAttribute('data-color-mode', 'dark');
    await vi.waitFor(() => {
      expect(onMode).toHaveBeenLastCalledWith('dark');
    });
    stop();

    expect(onMode.mock.calls).toEqual([['light'], ['dark']]);
  });

  it('follows the system in auto, and only reports real changes', () => {
    const root = document.documentElement;
    root.setAttribute('data-color-mode', 'auto');
    const system = scheme(false);
    const onMode = vi.fn();
    const stop = watchGitHubColorMode(onMode, { root, scheme: system.query });

    system.flip();
    system.flip();
    stop();

    expect(onMode.mock.calls).toEqual([['light'], ['dark'], ['light']]);
    expect(system.listening()).toBe(false);
  });

  it('reports a missing color mode once, and uses the system meanwhile', () => {
    const onMissing = vi.fn();
    const onMode = vi.fn();
    const stop = watchGitHubColorMode(onMode, {
      root: document.documentElement,
      scheme: scheme(true).query,
      onMissing,
    });
    stop();

    expect(onMode).toHaveBeenCalledWith('dark');
    expect(onMissing).toHaveBeenCalledOnce();
  });
});
