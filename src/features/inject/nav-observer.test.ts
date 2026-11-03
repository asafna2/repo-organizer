// @vitest-environment jsdom
// T7.05: github.com navigates without page loads (Turbo, React soft navigation, history). The
// observer turns every burst of navigation signals for one URL change into exactly one render,
// after the page settles, and the stale-badge symptom of Remu #34 goes away without a reload.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NAV_SETTLE_MS, observeNavigation } from './nav-observer';

function navigate(path: string): void {
  window.history.pushState({}, '', path);
}

let stop: (() => void) | null = null;

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState({}, '', '/example-user?tab=stars');
});

afterEach(() => {
  stop?.();
  stop = null;
  vi.useRealTimers();
});

function start(onPage = vi.fn<(url: string) => void>()) {
  stop = observeNavigation(onPage);
  return onPage;
}

describe('observeNavigation', () => {
  it('renders the first page once after it settles', () => {
    const onPage = start();

    expect(onPage).not.toHaveBeenCalled();
    vi.advanceTimersByTime(NAV_SETTLE_MS);
    expect(onPage).toHaveBeenCalledExactlyOnceWith(window.location.href);
  });

  it('renders once for one transition that sends many signals', async () => {
    const onPage = start();
    vi.advanceTimersByTime(NAV_SETTLE_MS);
    onPage.mockClear();

    navigate('/example-org/toolkit');
    document.dispatchEvent(new Event('turbo:load'));
    document.dispatchEvent(new Event('soft-nav:end'));
    window.dispatchEvent(new PopStateEvent('popstate'));
    document.body.append(document.createElement('div'));
    await Promise.resolve();
    vi.advanceTimersByTime(NAV_SETTLE_MS);

    expect(onPage).toHaveBeenCalledExactlyOnceWith('http://localhost:3000/example-org/toolkit');
  });

  it('notices a URL change from a DOM change alone, and waits until the page settles', async () => {
    const onPage = start();
    vi.advanceTimersByTime(NAV_SETTLE_MS);
    onPage.mockClear();

    navigate('/example-user?tab=repositories');
    document.body.append(document.createElement('section'));
    await Promise.resolve();
    vi.advanceTimersByTime(NAV_SETTLE_MS - 1);
    expect(onPage).not.toHaveBeenCalled();
    document.body.append(document.createElement('section'));
    await Promise.resolve();
    vi.advanceTimersByTime(NAV_SETTLE_MS - 1);
    expect(onPage).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);

    expect(onPage).toHaveBeenCalledOnce();
  });

  it('renders once per transition, for each of several transitions', () => {
    const onPage = start();
    vi.advanceTimersByTime(NAV_SETTLE_MS);

    navigate('/example-org/toolkit');
    document.dispatchEvent(new Event('turbo:load'));
    vi.advanceTimersByTime(NAV_SETTLE_MS);
    navigate('/example-user?tab=stars&page=2');
    window.dispatchEvent(new PopStateEvent('popstate'));
    vi.advanceTimersByTime(NAV_SETTLE_MS);

    expect(onPage.mock.calls.map(([url]) => new URL(url).pathname + new URL(url).search)).toEqual([
      '/example-user?tab=stars',
      '/example-org/toolkit',
      '/example-user?tab=stars&page=2',
    ]);
  });

  it('does not render again for signals without a URL change', async () => {
    const onPage = start();
    vi.advanceTimersByTime(NAV_SETTLE_MS);

    document.dispatchEvent(new Event('turbo:load'));
    document.body.append(document.createElement('div'));
    await Promise.resolve();
    vi.advanceTimersByTime(NAV_SETTLE_MS * 3);

    expect(onPage).toHaveBeenCalledOnce();
  });

  it('ignores a change to the hash only', () => {
    const onPage = start();
    vi.advanceTimersByTime(NAV_SETTLE_MS);

    navigate('/example-user?tab=stars#readme');
    window.dispatchEvent(new PopStateEvent('popstate'));
    vi.advanceTimersByTime(NAV_SETTLE_MS);

    expect(onPage).toHaveBeenCalledOnce();
  });

  it('stops listening and drops a pending render when stopped', () => {
    const onPage = start();
    vi.advanceTimersByTime(NAV_SETTLE_MS);
    navigate('/example-org/toolkit');
    document.dispatchEvent(new Event('turbo:load'));

    stop?.();
    stop = null;
    vi.advanceTimersByTime(NAV_SETTLE_MS * 2);
    navigate('/example-org/other');
    window.dispatchEvent(new PopStateEvent('popstate'));
    vi.advanceTimersByTime(NAV_SETTLE_MS * 2);

    expect(onPage).toHaveBeenCalledOnce();
  });

  it('keeps observing when a render throws', () => {
    const onPage = vi.fn<(url: string) => void>(() => {
      throw new Error('render failed');
    });
    start(onPage);

    expect(() => vi.advanceTimersByTime(NAV_SETTLE_MS)).not.toThrow();
    navigate('/example-org/toolkit');
    document.dispatchEvent(new Event('turbo:load'));
    vi.advanceTimersByTime(NAV_SETTLE_MS);

    expect(onPage).toHaveBeenCalledTimes(2);
  });
});
