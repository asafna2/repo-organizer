// The local changes that make a Gist sync run (PRD 3.7, T8.07). Extension pages write IndexedDB
// directly, so the background learns of their edits through Dexie's `storagemutated` event,
// which Dexie spreads to every context of the extension (BroadcastChannel). Only the user data
// tables count. The sync's own writes fire it too; the debounce then finds no edit since the last
// sync (gist-scheduler.ts) and does not run.
import Dexie, { type ObservabilitySet } from 'dexie';
import { USER_DATA_COLLECTIONS } from '@/features/export-import/user-data-snapshot';
import { DB_NAME } from '@/shared/db/schema';

/** Whether a mutated part (`idb://<db>/<table>/...`) is a user data table of `dbName`. */
export function isUserDataPart(part: string, dbName: string = DB_NAME): boolean {
  const prefix = `idb://${dbName}/`;
  if (!part.startsWith(prefix)) {
    return false;
  }
  const table = part.slice(prefix.length).split('/')[0] ?? '';
  return (USER_DATA_COLLECTIONS as readonly string[]).includes(table);
}

/** Calls `onChange` after every write to the user data; returns a function that stops it. */
export function watchUserData(onChange: () => void, dbName: string = DB_NAME): () => void {
  const listener = (parts: ObservabilitySet) => {
    if (Object.keys(parts).some((part) => isUserDataPart(part, dbName))) {
      onChange();
    }
  };
  Dexie.on('storagemutated', listener);
  return () => {
    Dexie.on.storagemutated.unsubscribe(listener);
  };
}
