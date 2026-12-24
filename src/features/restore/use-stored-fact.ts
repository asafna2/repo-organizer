// D62: a yes-or-no fact of storage.local, read again whenever one of its keys changes there, as
// the markers that survive a wiped IndexedDB are (use-synced-once.ts, use-restoring.ts). Null
// until the first read. `read` and `keys` should be module constants, so the listener stays.
import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';

export function useStoredFact(
  read: () => Promise<boolean>,
  keys: readonly string[],
): boolean | null {
  const [fact, setFact] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    const reread = (): void => {
      void read().then((value) => {
        if (live) {
          setFact(value);
        }
      });
    };
    const listener = (changes: Record<string, unknown>, area: string): void => {
      if (area === 'local' && keys.some((key) => key in changes)) {
        reread();
      }
    };
    reread();
    browser.storage.onChanged.addListener(listener);
    return () => {
      live = false;
      browser.storage.onChanged.removeListener(listener);
    };
  }, [read, keys]);
  return fact;
}
