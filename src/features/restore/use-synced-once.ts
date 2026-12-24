// D62, R12: whether this browser ever finished a Gist sync of the stored profile's account, so the
// restore's first step can say a backup exists. The marker and the profile live in storage.local,
// which survives a wiped IndexedDB; the profile is read from there directly, since a lost token
// hides it from useAuthStatus (review F5a). Review F2: it is read again when either changes, for
// the library's "the backup is waiting" alert. Null until it was read.
import { useEffect, useState } from 'react';
import { browser } from 'wxt/browser';
import { AUTH_PROFILE_KEY } from '@/features/auth/auth-keys';
import { SYNCED_ONCE_KEY, syncedOnceHere } from '@/features/gist-sync/synced-once';

export function useSyncedOnce(): boolean | null {
  const [synced, setSynced] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    const read = (): void => {
      void syncedOnceHere().then((value) => {
        if (live) {
          setSynced(value);
        }
      });
    };
    const listener = (changes: Record<string, unknown>, area: string): void => {
      if (area === 'local' && (SYNCED_ONCE_KEY in changes || AUTH_PROFILE_KEY in changes)) {
        read();
      }
    };
    read();
    browser.storage.onChanged.addListener(listener);
    return () => {
      live = false;
      browser.storage.onChanged.removeListener(listener);
    };
  }, []);
  return synced;
}
