import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { finishCapturePage, type FinishDeps } from './capture-finish';

// T7.18: after a save, `#/capture` finishes. The context menu opens it in a new tab, which closes
// itself; when an open dashboard tab was moved to `#/capture` instead (openDashboard brings an open
// one to the front), closing it would close the user's dashboard, so it goes back to its route.

function deps(fields: Partial<FinishDeps> = {}): FinishDeps {
  return {
    historyLength: () => 1,
    back: vi.fn(),
    currentTabId: () => Promise.resolve(7),
    removeTab: vi.fn(() => Promise.resolve()),
    closeWindow: vi.fn(),
    ...fields,
  };
}

describe('finishCapturePage', () => {
  it('closes a tab that opened on #/capture', async () => {
    const used = deps();

    expect(await finishCapturePage(used)).toBe('closed');
    expect(used.removeTab).toHaveBeenCalledWith(7);
    expect(used.back).not.toHaveBeenCalled();
  });

  it('goes back when an open dashboard tab was moved to #/capture', async () => {
    const used = deps({ historyLength: () => 3 });

    expect(await finishCapturePage(used)).toBe('back');
    expect(used.back).toHaveBeenCalledOnce();
    expect(used.removeTab).not.toHaveBeenCalled();
  });

  it('closes the window when the tab cannot be found or removed', async () => {
    const unknown = deps({ currentTabId: () => Promise.resolve(undefined) });
    const refused = deps({ removeTab: vi.fn(() => Promise.reject(new Error('gone'))) });

    expect(await finishCapturePage(unknown)).toBe('closed');
    expect(unknown.closeWindow).toHaveBeenCalledOnce();
    expect(await finishCapturePage(refused)).toBe('closed');
    expect(refused.closeWindow).toHaveBeenCalledOnce();
  });
});

// The page's own finish (PAGE_FINISH): the history of the window, and the tabs API for its tab.
describe('finishCapturePage on the page', () => {
  function stubWindow(length: number) {
    const page = { history: { length, back: vi.fn() }, close: vi.fn() };
    vi.stubGlobal('window', page);
    return page;
  }

  it('removes its own tab through the tabs API', async () => {
    const page = stubWindow(1);
    const tab = await fakeBrowser.tabs.create({ url: 'https://example.com/' });
    // The promise form of getCurrent (the spy's type takes the callback overload, so `never`).
    vi.spyOn(fakeBrowser.tabs, 'getCurrent').mockResolvedValue(tab as never);
    const remove = vi.spyOn(fakeBrowser.tabs, 'remove').mockResolvedValue(undefined);

    expect(await finishCapturePage()).toBe('closed');
    expect(remove).toHaveBeenCalledWith(tab.id);
    expect(page.close).not.toHaveBeenCalled();
  });

  it('goes back in the history of a dashboard tab moved to #/capture', async () => {
    const page = stubWindow(2);

    expect(await finishCapturePage()).toBe('back');
    expect(page.history.back).toHaveBeenCalledOnce();
  });

  it('closes the window when the tabs API knows no tab of its own', async () => {
    const page = stubWindow(1);
    vi.spyOn(fakeBrowser.tabs, 'getCurrent').mockResolvedValue(undefined);

    expect(await finishCapturePage()).toBe('closed');
    expect(page.close).toHaveBeenCalledOnce();
  });
});
