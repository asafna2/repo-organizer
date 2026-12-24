// D62, R12: whether this browser ever finished a Gist sync, so the restore's first step can say a
// backup exists. The marker lives in storage.local, which survives a wiped IndexedDB; null until
// it was read.
import { useEffect, useState } from 'react';
import { readSyncedOnce } from '@/features/gist-sync/synced-once';

export function useSyncedOnce(): boolean | null {
  const [synced, setSynced] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    void readSyncedOnce().then((value) => {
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
