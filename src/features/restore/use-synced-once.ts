// D62, R12: whether this browser ever finished a Gist sync of the stored profile's account, so the
// restore's first step can say a backup exists. The marker and the profile live in storage.local,
// which survives a wiped IndexedDB; the profile is read from there directly, since a lost token
// hides it from useAuthStatus (review F5a). Null until it was read.
import { useEffect, useState } from 'react';
import { syncedOnceHere } from '@/features/gist-sync/synced-once';

export function useSyncedOnce(): boolean | null {
  const [synced, setSynced] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    void syncedOnceHere().then((value) => {
      if (live) {
        setSynced(value);
      }
    });
    return () => {
      live = false;
    };
  }, []);
  return synced;
}
