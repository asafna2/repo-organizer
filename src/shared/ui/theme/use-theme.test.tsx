import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyTheme, PREFERS_DARK_QUERY, type ThemeSetting } from './theme';
import { usePrefersDark, useTheme } from './use-theme';

type Listener = (event: MediaQueryListEvent) => void;

/** jsdom has no matchMedia: a controllable stand-in for the dark color scheme query. */
function stubColorScheme(prefersDark: boolean) {
  let matches = prefersDark;
  let listeners: readonly Listener[] = [];
  const query = {
    media: PREFERS_DARK_QUERY,
    get matches() {
      return matches;
    },
    addEventListener: (_type: 'change', listener: Listener) => {
      listeners = [...listeners, listener];
    },
    removeEventListener: (_type: 'change', listener: Listener) => {
      listeners = listeners.filter((entry) => entry !== listener);
    },
  };
  const matchMedia = vi.fn((media: string) => {
    expect(media).toBe(PREFERS_DARK_QUERY);
    return query;
  });
  vi.stubGlobal('matchMedia', matchMedia);

  return {
    change(next: boolean) {
      matches = next;
      const event = { matches: next, media: PREFERS_DARK_QUERY } as MediaQueryListEvent;
      act(() => {
        listeners.forEach((listener) => {
          listener(event);
        });
      });
    },
    listenerCount: () => listeners.length,
  };
}

function rootTheme(): string | null {
  return document.documentElement.getAttribute('data-theme');
}

describe('useTheme', () => {
  afterEach(() => {
    document.documentElement.removeAttribute('data-theme');
  });

  it('follows the system for the system setting', () => {
    stubColorScheme(true);

    const { result } = renderHook(() => useTheme('system'));

    expect(result.current).toBe('dark');
    expect(rootTheme()).toBe('dark');
  });

  it('follows a change of the system preference at runtime', () => {
    const scheme = stubColorScheme(true);
    const { result } = renderHook(() => useTheme('system'));

    scheme.change(false);
    expect(result.current).toBe('light');
    expect(rootTheme()).toBe('light');

    scheme.change(true);
    expect(result.current).toBe('dark');
    expect(rootTheme()).toBe('dark');
  });

  it('ignores the system for an explicit setting', () => {
    const scheme = stubColorScheme(true);
    const { result } = renderHook(() => useTheme('light'));

    expect(rootTheme()).toBe('light');
    scheme.change(false);
    scheme.change(true);

    expect(result.current).toBe('light');
    expect(rootTheme()).toBe('light');
  });

  it('applies a new setting right away', () => {
    stubColorScheme(false);
    const { result, rerender } = renderHook(({ setting }) => useTheme(setting), {
      initialProps: { setting: 'dark' as ThemeSetting },
    });
    expect(rootTheme()).toBe('dark');

    rerender({ setting: 'system' });
    expect(result.current).toBe('light');
    expect(rootTheme()).toBe('light');

    rerender({ setting: 'dark' });
    expect(rootTheme()).toBe('dark');
  });

  it('writes data-theme on the given root instead of the document', () => {
    stubColorScheme(false);
    const host = document.createElement('div');

    renderHook(() => useTheme('dark', host));

    expect(host.getAttribute('data-theme')).toBe('dark');
    expect(rootTheme()).toBeNull();
  });

  it('stops listening to the system after unmount', () => {
    const scheme = stubColorScheme(false);
    const { unmount } = renderHook(() => useTheme('system'));
    expect(scheme.listenerCount()).toBe(1);

    unmount();

    expect(scheme.listenerCount()).toBe(0);
  });

  it('treats a page without matchMedia as a light system', () => {
    const { result } = renderHook(() => useTheme('system'));

    expect(result.current).toBe('light');
    expect(rootTheme()).toBe('light');
  });
});

describe('usePrefersDark', () => {
  it('reports the system preference and its changes', () => {
    const scheme = stubColorScheme(true);
    const { result } = renderHook(() => usePrefersDark());
    expect(result.current).toBe(true);

    scheme.change(false);

    expect(result.current).toBe(false);
  });

  it('is false without matchMedia', () => {
    const { result } = renderHook(() => usePrefersDark());

    expect(result.current).toBe(false);
  });
});

describe('applyTheme', () => {
  it('sets data-theme on the element', () => {
    const element = document.createElement('main');

    applyTheme('dark', element);
    expect(element.getAttribute('data-theme')).toBe('dark');

    applyTheme('light', element);
    expect(element.getAttribute('data-theme')).toBe('light');
  });
});
