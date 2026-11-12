// Every store of a page shares ONE SyncMetaSource, so the stamps of all its writes keep increasing
// together (PRD 3.3); this module is the only place the UI gets it from, so it can switch to a
// shared accessor in one line. Perf (2026-11-12): apart from user-stores.ts, so a page that needs
// one store (the popup, the link store) does not load every store with it.
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import {
  createSyncMetaSource,
  getSyncMeta,
  type SyncMetaSource,
} from '@/shared/sync-meta/sync-meta';

// Pages use getDb() and share the context's one source (getSyncMeta); tests may open other
// databases, which get one source each.
let sources: readonly { readonly db: RepoOrganizerDb; readonly meta: SyncMetaSource }[] = [];

/** The SyncMetaSource of this page for `db`: the same one on every call. */
export function uiSyncMeta(db: RepoOrganizerDb = getDb()): SyncMetaSource {
  if (db === getDb()) {
    return getSyncMeta();
  }
  const known = sources.find((entry) => entry.db === db);
  if (known !== undefined) {
    return known.meta;
  }
  const meta = createSyncMetaSource(db);
  sources = [...sources, { db, meta }];
  return meta;
}
