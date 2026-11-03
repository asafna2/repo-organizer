import { describe, expect, it, vi } from 'vitest';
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
