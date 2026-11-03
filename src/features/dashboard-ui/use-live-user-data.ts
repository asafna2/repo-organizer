// The Phase 3 user data, kept live with Dexie's liveQuery and indexed by repository for the views.
import type { RepoUserData } from '@/features/search/repo-view';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Tag } from '@/shared/db/types';

export interface LiveUserDataOptions {
  /** Reads the tables again whenever it changes (the end of a sync). */
  readonly refreshKey?: string;
  /** Above 0, changes are delivered at most once per this many milliseconds (during a sync). */
  readonly throttleMs?: number;
  readonly db?: RepoOrganizerDb;
}

export interface LiveUserData {
  /** The live records indexed by repository; a new object only after a write. */
  readonly data: RepoUserData;
  /** Every live tag, by normalized name: the tag picker's vocabulary. */
  readonly tags: readonly Tag[];
  /** Whether any live tag, tagging, note, link or saved repository exists. */
  readonly hasData: boolean;
  /** Whether the last read failed. */
  readonly failed: boolean;
}

export function useLiveUserData(options: LiveUserDataOptions = {}): LiveUserData {
  throw new Error(`not implemented: ${typeof options}`);
}
