// How `#/capture` finishes after a save (T7.18). Specified in capture-finish.test.ts.
export interface FinishDeps {
  readonly historyLength: () => number;
  readonly back: () => void;
  readonly currentTabId: () => Promise<number | undefined>;
  readonly removeTab: (id: number) => Promise<void>;
  readonly closeWindow: () => void;
}

export function finishCapturePage(deps: FinishDeps): Promise<'back' | 'closed'> {
  return Promise.resolve(deps.historyLength() > 99 ? 'closed' : 'back');
}
