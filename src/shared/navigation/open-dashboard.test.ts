import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Browser } from 'wxt/browser';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { logger } from '@/shared/logger';
import { DASHBOARD_PATH, openDashboard } from './open-dashboard';

type ExtensionContext = Browser.runtime.ExtensionContext;

// getContexts is overloaded (promise and callback); spy on the promise form.
type GetContexts = (filter: Browser.runtime.ContextFilter) => Promise<ExtensionContext[]>;

function mockContexts(contexts: readonly ExtensionContext[]) {
  const runtime = fakeBrowser.runtime as { getContexts: GetContexts };
  return vi.spyOn(runtime, 'getContexts').mockResolvedValue([...contexts]);
}

function dashboardUrl(): string {
  return fakeBrowser.runtime.getURL(DASHBOARD_PATH);
}

function tabContext(documentUrl: string, tabId: number, windowId: number): ExtensionContext {
  return {
    contextId: `context-${String(tabId)}`,
    contextType: 'TAB',
    documentUrl,
    frameId: 0,
    incognito: false,
    tabId,
    windowId,
  };
}

async function openTab(
  url: string,
): Promise<{ readonly tabId: number; readonly windowId: number }> {
  const tab = await fakeBrowser.tabs.create({ url });
  if (tab.id === undefined) {
    throw new Error('The fake browser returned a tab without an id.');
  }
  return { tabId: tab.id, windowId: tab.windowId };
}

describe('openDashboard', () => {
  beforeEach(() => {
    logger.clear();
  });

  it('opens the dashboard in a new tab when none is open', async () => {
    mockContexts([]);
    const create = vi.spyOn(fakeBrowser.tabs, 'create');

    await openDashboard();

    expect(create).toHaveBeenCalledExactlyOnceWith({ url: dashboardUrl() });
  });

  it('brings an open dashboard tab and its window to the front instead', async () => {
    const { tabId, windowId } = await openTab('https://example.invalid/');
    mockContexts([tabContext(`${dashboardUrl()}#/repos`, tabId, windowId)]);
    const create = vi.spyOn(fakeBrowser.tabs, 'create');
    const updateTab = vi.spyOn(fakeBrowser.tabs, 'update');
    const updateWindow = vi.spyOn(fakeBrowser.windows, 'update');

    await openDashboard();

    expect(updateTab).toHaveBeenCalledExactlyOnceWith(tabId, { active: true });
    expect(updateWindow).toHaveBeenCalledExactlyOnceWith(windowId, { focused: true });
    expect(create).not.toHaveBeenCalled();
  });

  it('opens a new tab when the dashboard tab closes before it comes to the front', async () => {
    mockContexts([tabContext(dashboardUrl(), 4242, 1)]);
    vi.spyOn(fakeBrowser.tabs, 'update').mockRejectedValue(new Error('No tab with id: 4242.'));
    const updateWindow = vi.spyOn(fakeBrowser.windows, 'update');
    const create = vi.spyOn(fakeBrowser.tabs, 'create');

    await openDashboard();

    expect(create).toHaveBeenCalledExactlyOnceWith({ url: dashboardUrl() });
    expect(updateWindow).not.toHaveBeenCalled();
  });

  it('asks only for tab contexts', async () => {
    const getContexts = mockContexts([]);

    await openDashboard();

    expect(getContexts).toHaveBeenCalledWith({ contextTypes: ['TAB'] });
  });

  it('ignores other pages of the extension', async () => {
    const { tabId, windowId } = await openTab('https://example.invalid/');
    mockContexts([tabContext(fakeBrowser.runtime.getURL('/options.html'), tabId, windowId)]);
    const create = vi.spyOn(fakeBrowser.tabs, 'create');

    await openDashboard();

    expect(create).toHaveBeenCalledExactlyOnceWith({ url: dashboardUrl() });
  });

  it('opens a new tab where the browser cannot list its contexts', async () => {
    // The fake browser does not implement getContexts: it throws, like a browser without it.
    const create = vi.spyOn(fakeBrowser.tabs, 'create');

    await openDashboard();

    expect(create).toHaveBeenCalledExactlyOnceWith({ url: dashboardUrl() });
  });

  it('logs instead of throwing when no tab can open', async () => {
    mockContexts([]);
    vi.spyOn(fakeBrowser.tabs, 'create').mockRejectedValue(new Error('blocked'));

    await expect(openDashboard()).resolves.toBeUndefined();

    expect(logger.entries().at(-1)).toMatchObject({
      level: 'error',
      message: 'Could not open the dashboard tab.',
      context: { reason: 'blocked' },
    });
  });
});

describe('openDashboard with a route (P5)', () => {
  it('opens a route of the dashboard, such as the follow-up view', async () => {
    mockContexts([]);
    const create = vi.spyOn(fakeBrowser.tabs, 'create');

    await openDashboard('#/due');

    expect(create).toHaveBeenCalledExactlyOnceWith({ url: `${dashboardUrl()}#/due` });
  });

  it('moves an open dashboard tab to the route and brings it to the front', async () => {
    const { tabId, windowId } = await openTab('https://example.invalid/');
    mockContexts([tabContext(`${dashboardUrl()}#/repos`, tabId, windowId)]);
    const updateTab = vi.spyOn(fakeBrowser.tabs, 'update');

    await openDashboard('#/due');

    expect(updateTab).toHaveBeenCalledExactlyOnceWith(tabId, {
      active: true,
      url: `${dashboardUrl()}#/due`,
    });
  });
});

// Code review L-C: the visit mark (M5) is added in one place, here, for the repository and capture
// routes, so every way of opening them marks them: the popup's "Open in dashboard" after a save
// too. Other routes stay as they are.
describe('openDashboard with a route that reads itself again', () => {
  const clock = { now: () => 1_700_000_000_000 };

  it.each([
    ['#/repo/example-org/toolkit', '#/repo/example-org/toolkit?at=1700000000000'],
    ['#/capture', '#/capture?at=1700000000000'],
    // Try-out 2026-11-12: the popup's quick save carries a "just saved" mark as well.
    [
      '#/repo/example-org/toolkit?saved=new',
      '#/repo/example-org/toolkit?saved=new&at=1700000000000',
    ],
  ] as const)('gives %s a fresh visit mark, in a new tab or an open one', async (route, marked) => {
    mockContexts([]);
    const create = vi.spyOn(fakeBrowser.tabs, 'create');

    await openDashboard(route, clock);

    expect(create).toHaveBeenCalledExactlyOnceWith({ url: `${dashboardUrl()}${marked}` });

    const { tabId, windowId } = await openTab('https://example.invalid/');
    mockContexts([tabContext(`${dashboardUrl()}#/`, tabId, windowId)]);
    const update = vi.spyOn(fakeBrowser.tabs, 'update');

    await openDashboard(route, clock);

    expect(update).toHaveBeenCalledWith(tabId, { active: true, url: `${dashboardUrl()}${marked}` });
  });

  it('keeps the visit mark a repository route has already', async () => {
    mockContexts([]);
    const create = vi.spyOn(fakeBrowser.tabs, 'create');

    await openDashboard('#/repo/example-org/toolkit?at=5', clock);

    expect(create).toHaveBeenCalledExactlyOnceWith({
      url: `${dashboardUrl()}#/repo/example-org/toolkit?at=5`,
    });
  });

  it('leaves the other routes without a mark', async () => {
    mockContexts([]);
    const create = vi.spyOn(fakeBrowser.tabs, 'create');

    await openDashboard('#/folders/f-1', clock);

    expect(create).toHaveBeenCalledExactlyOnceWith({ url: `${dashboardUrl()}#/folders/f-1` });
  });
});
