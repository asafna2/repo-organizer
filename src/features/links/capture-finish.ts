// How `#/capture` finishes after a save (T7.18). The context menu opens the dashboard there: in a
// new tab, which then closes itself (`tabs.remove` of its own tab needs no `tabs` permission), or,
// when a dashboard tab is open already, by moving that tab to `#/capture` (openDashboard). Closing
// that one would close the user's dashboard, so a tab with history goes back to its route instead.
import { browser } from 'wxt/browser';

export interface FinishDeps {
  readonly historyLength: () => number;
  readonly back: () => void;
  readonly currentTabId: () => Promise<number | undefined>;
  readonly removeTab: (id: number) => Promise<void>;
  readonly closeWindow: () => void;
}

export const PAGE_FINISH: FinishDeps = {
  historyLength: () => window.history.length,
  back: () => {
    window.history.back();
  },
  currentTabId: async () => (await browser.tabs.getCurrent())?.id,
  removeTab: (id) => browser.tabs.remove(id),
  closeWindow: () => {
    window.close();
  },
};

/** Whether the page goes back when it finishes, rather than closing its tab (UI review L6). */
export function finishesBack(deps: Pick<FinishDeps, 'historyLength'> = PAGE_FINISH): boolean {
  return deps.historyLength() > 1;
}

export async function finishCapturePage(
  deps: FinishDeps = PAGE_FINISH,
): Promise<'back' | 'closed'> {
  if (finishesBack(deps)) {
    deps.back();
    return 'back';
  }
  try {
    const id = await deps.currentTabId();
    if (id === undefined) {
      deps.closeWindow();
    } else {
      await deps.removeTab(id);
    }
  } catch {
    deps.closeWindow();
  }
  return 'closed';
}
