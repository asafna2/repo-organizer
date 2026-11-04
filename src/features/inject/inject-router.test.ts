// @vitest-environment jsdom
// @vitest-environment-options { "url": "https://github.com/" }
// T7.10, D26: the one content script routes every page to the handler of its surface, and a page
// without a surface (or a surface without a handler) is left untouched.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { routePage, startInjection, type SurfaceHandlers } from './inject-router';
import { NAV_SETTLE_MS } from './nav-observer';

const VIEWER = 'example-user';

function spies() {
  return {
    'stars-tab': vi.fn(),
    'repos-tab': vi.fn(),
    'repo-page': vi.fn(),
    'owner-page': vi.fn(),
    other: vi.fn(),
  } satisfies SurfaceHandlers;
}

describe('routePage', () => {
  it.each([
    ['https://github.com/example-user?tab=stars', 'stars-tab'],
    ['https://github.com/example-user?tab=repositories', 'repos-tab'],
    ['https://github.com/example-org/toolkit', 'repo-page'],
    ['https://github.com/orgs/example-org/repositories', 'owner-page'],
    ['https://github.com/settings/profile', 'other'],
  ] as const)('sends %s to the %s handler only', (url, kind) => {
    const handlers = spies();

    expect(routePage(url, VIEWER, handlers).kind).toBe(kind);
    expect(handlers[kind]).toHaveBeenCalledOnce();
    Object.entries(handlers)
      .filter(([name]) => name !== kind)
      .forEach(([, handler]) => {
        expect(handler).not.toHaveBeenCalled();
      });
  });

  it('passes the detected page to the handler', () => {
    const handlers = spies();

    routePage('https://github.com/example-org/toolkit', VIEWER, handlers);

    expect(handlers['repo-page']).toHaveBeenCalledWith(
      { kind: 'repo-page', owner: 'example-org', repo: 'toolkit', fullName: 'example-org/toolkit' },
      'navigation',
    );
  });

  it('does nothing for a surface without a handler', () => {
    expect(routePage('https://github.com/example-org/toolkit', VIEWER, {}).kind).toBe('repo-page');
  });
});

describe('startInjection', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.history.replaceState({}, '', '/example-user?tab=stars');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('routes the first page and each navigation with the current viewer login', () => {
    const handlers = spies();
    let viewer: string | null = null;
    const stop = startInjection({ handlers, viewerLogin: () => viewer });

    vi.advanceTimersByTime(NAV_SETTLE_MS);
    viewer = VIEWER;
    window.history.pushState({}, '', '/example-user?tab=repositories');
    window.dispatchEvent(new PopStateEvent('popstate'));
    vi.advanceTimersByTime(NAV_SETTLE_MS);
    stop();

    // Without a known viewer the stars tab is nobody's own, so nothing is routed to it.
    expect(handlers.other).toHaveBeenCalledOnce();
    expect(handlers['repos-tab']).toHaveBeenCalledOnce();
  });

  // Code review H1: new content at the same URL, or a stale render, reaches the same handler.
  it('routes a stale page again as new content', async () => {
    const handlers = spies();
    let stale = false;
    const stop = startInjection({ handlers, viewerLogin: () => VIEWER, stale: () => stale });

    vi.advanceTimersByTime(NAV_SETTLE_MS);
    stale = true;
    document.body.append(document.createElement('div'));
    await Promise.resolve();
    vi.advanceTimersByTime(NAV_SETTLE_MS);
    stop();

    expect(handlers['stars-tab']).toHaveBeenNthCalledWith(1, expect.anything(), 'navigation');
    expect(handlers['stars-tab']).toHaveBeenNthCalledWith(2, expect.anything(), 'content');
  });

  it('mounts nothing by default', () => {
    const before = document.body.innerHTML;
    const stop = startInjection();

    vi.advanceTimersByTime(NAV_SETTLE_MS);
    stop();

    expect(document.body.innerHTML).toBe(before);
  });
});
