// Sync state per source (PRD 3.3, 3.5) in the `syncState` table: the checkpoint of a running
// full sync (`runId`, `nextUrl`, `checkpointAt`), the high-water mark of the stars and the last
// result. The rows are tiny, so reads are validated too: a damaged row reads as a source that
// never ran, and leaves a diagnostic that names the key only.
import type { RepoOrganizerDb } from '@/shared/db/db';
import { initialSyncState, syncStateSchema } from '@/shared/db/schema';
import type { SyncKey, SyncState } from '@/shared/db/types';
import { logger as sharedLogger, type Logger } from '@/shared/logger';

export interface SyncStateStore {
  /** The state of `key`; the initial state when none is stored or the stored one is damaged. */
  readonly load: (key: SyncKey) => Promise<SyncState>;
  readonly loadMany: (keys: readonly SyncKey[]) => Promise<readonly SyncState[]>;
  /** Validates and writes the state; an invalid state throws and nothing is written. */
  readonly save: (state: SyncState) => Promise<SyncState>;
}

export function createSyncStateStore(
  db: RepoOrganizerDb,
  log: Logger = sharedLogger,
): SyncStateStore {
  const read = (key: SyncKey, stored: unknown): SyncState => {
    if (stored === undefined) {
      return initialSyncState(key);
    }
    const parsed = syncStateSchema.safeParse(stored);
    if (parsed.success && parsed.data.key === key) {
      return parsed.data;
    }
    log.warn('A stored sync state was damaged and reads as never run.', { key });
    return initialSyncState(key);
  };

  return {
    load: async (key) => read(key, await db.syncState.get(key)),
    loadMany: async (keys) => {
      const stored = await db.syncState.bulkGet([...keys]);
      return keys.map((key, index) => read(key, stored[index]));
    },
    save: async (state) => {
      const valid = syncStateSchema.parse(state);
      await db.syncState.put(valid);
      return valid;
    },
  };
}
