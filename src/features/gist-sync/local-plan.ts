// What a Gist merge writes on this device (PRD 3.7, T8.06; fix round), planned against the user
// data as it is now, read again inside the write transaction. A merged record is put when this
// device lacks it or holds an older version (a local stamp far in the future never counts as
// newer: gist-clamp.ts); a note is put whenever it differs, since its vector decided it already
// (R3-4, note-vectors.ts). A local record that changed since the merge read it (an edit made while
// the sync was on the network) is left as it is, never overwritten or deleted; its key is reported
// `touched`, so the push sends the local version (code review M4). Rules of the device on top:
// - one tag per name: of the tags the merge keeps for one name, only the one `nameKeeper` picks is
//   stored (the `&normalized` index covers tombstones too); the others leave the device, and so
//   do the taggings of tags it does not store;
// - a record whose parent this device does not store (a tagging of an unread tag, a membership or
//   folder link of a missing folder, a folder below a missing one) waits in the gist (code review
//   H4): an export of this device must always pass its integrity check;
// - a saved repository takes its name from this device's `repos` row, else its own saved record,
//   and only then from the gist (security review L2); one this device cannot name waits;
// - a private GitHub List mapping that the gist never carries (gist-privacy.ts) stays;
// - an import batch passes the batch guard (batch-guard.ts, security review H1);
// - a key the merge dropped (an old tombstone) leaves the device while the local record is a
//   tombstone too.
import type { UserDataSnapshot } from '@/features/export-import/user-data-snapshot';
import type { Folder, ImportBatch, Repo, SavedRepo, SyncMeta, Tag } from '@/shared/db/types';
import { compareSyncMeta } from '@/shared/sync-meta/sync-meta';
import { guardBatch } from './batch-guard';
import { isFarFuture } from './gist-clamp';
import { sameRecord } from './lww';
import type { KeysByCollection } from './merge';
import { isListMarker } from './gist-privacy';
import { danglingFolders } from './merge-folders';
import { nameKeeper } from './merge-tags';
import { KEY_OF, SYNC_COLLECTIONS, type SyncCollection, type SyncData } from './sync-data';

type AnyRecord = SyncMeta & Readonly<Record<string, unknown>>;
type ByCollection<T> = Readonly<Record<SyncCollection, T>>;

export interface LocalPlan {
  readonly puts: ByCollection<readonly AnyRecord[]>;
  /** Local records to delete, as they are now. */
  readonly deletes: ByCollection<readonly AnyRecord[]>;
  /** Keys whose local record changed since the merge read it. */
  readonly touched: ByCollection<ReadonlySet<string>>;
  /** Saved repositories this device cannot name yet. */
  readonly unnamed: number;
}

export interface PlanContext {
  readonly rows: ReadonlyMap<number, Repo>;
  readonly deviceId: string;
  readonly now: number;
  /** Keys of the notes that wait (re-review 2 M-2): never written here this run. */
  readonly waitingNotes?: ReadonlySet<string>;
}

function recordsOf(data: UserDataSnapshot | SyncData, collection: SyncCollection) {
  return data[collection] as unknown as readonly AnyRecord[];
}

/** The tags this device stores: one per name. */
export function storableTags(tags: readonly Tag[]): ReadonlySet<string> {
  const groups = Map.groupBy(tags, (tag) => tag.normalized);
  return new Set(
    [...groups.values()].flatMap((group) => {
      const keeper = nameKeeper(group);
      return keeper === undefined ? [] : [keeper.id];
    }),
  );
}

interface CollectionInput {
  readonly collection: SyncCollection;
  readonly current: readonly AnyRecord[];
  /** The local records the merge read. */
  readonly read: readonly AnyRecord[];
  readonly final: readonly AnyRecord[];
  readonly removed: readonly string[];
  /** Keys left as they are here (a note that waits, re-review 2 M-2). */
  readonly frozen: ReadonlySet<string>;
  readonly now: number;
  /** Whether a merged record may be stored here. */
  readonly storable: (record: AnyRecord) => boolean;
  /** The version this device stores of a merged record, given its own; null for none. */
  readonly adapt: (record: AnyRecord, local: AnyRecord | undefined) => AnyRecord | null;
}

function isNewer(local: AnyRecord | undefined, record: AnyRecord, now: number): boolean {
  if (local === undefined) {
    return true;
  }
  const localAhead = compareSyncMeta(local, record) > 0 && !isFarFuture(local.updatedAt, now);
  return !sameRecord(local, record) && !localAhead;
}

function planCollection(input: CollectionInput) {
  const keyOf = KEY_OF[input.collection];
  const current = new Map(input.current.map((record) => [keyOf(record), record]));
  const read = new Map(input.read.map((record) => [keyOf(record), record]));
  const untouched = (key: string) => {
    const now = current.get(key);
    const was = read.get(key);
    return now === undefined ? was === undefined : was !== undefined && sameRecord(was, now);
  };
  const touched: ReadonlySet<string> = new Set(
    [...current.keys()].filter((key) => !untouched(key)),
  );
  const puts = input.final.flatMap((record) => {
    const key = keyOf(record);
    const local = current.get(key);
    const stored = input.storable(record) ? input.adapt(record, local) : null;
    // R3-4: a note is written by the vector decision, whatever the stamps (note-vectors.ts).
    const wanted =
      stored !== null &&
      (input.collection === 'notes'
        ? local === undefined || !sameRecord(local, stored)
        : isNewer(local, stored, input.now));
    return wanted && untouched(key) && !input.frozen.has(key) ? [stored] : [];
  });
  const unstorable = input.final.flatMap((record) => {
    const local = current.get(keyOf(record));
    return local !== undefined && !input.storable(record) && untouched(keyOf(record))
      ? [local]
      : [];
  });
  const dropped = input.removed.flatMap((key) => {
    const local = current.get(key);
    return local !== undefined && local.deletedAt !== null && untouched(key) ? [local] : [];
  });
  return { puts, deletes: [...unstorable, ...dropped], touched };
}

/** The saved repositories named from this device first (security review L2). */
function namedSaved(
  final: SyncData,
  current: UserDataSnapshot,
  rows: ReadonlyMap<number, Repo>,
): { readonly records: readonly SavedRepo[]; readonly unnamed: number } {
  const local = new Map(current.savedRepos.map((record) => [record.repoId, record]));
  const refs = new Map(final.repoRefs.map((ref) => [ref.id, ref.fullName]));
  const named = final.savedRepos.map((record) => {
    const fullName =
      rows.get(record.repoId)?.fullName ??
      local.get(record.repoId)?.fullName ??
      record.fullName ??
      refs.get(record.repoId) ??
      null;
    return fullName === null ? null : { ...record, fullName };
  });
  const records = named.flatMap((record) => (record === null ? [] : [record]));
  return { records, unnamed: named.length - records.length };
}

function rulesFor(final: SyncData, context: PlanContext) {
  const tagIds = storableTags(final.tags);
  const dangling = danglingFolders(final.folders);
  const folderIds: ReadonlySet<string> = new Set(
    final.folders.map((folder) => folder.id).filter((id) => !dangling.has(id)),
  );
  const inFolder = (record: AnyRecord, field: string) => {
    const id = record[field];
    return (
      record.deletedAt !== null || id === null || (typeof id === 'string' && folderIds.has(id))
    );
  };
  const storable: Partial<Record<SyncCollection, (record: AnyRecord) => boolean>> = {
    tags: (record) => tagIds.has(String(record.id)),
    repoTags: (record) => tagIds.has(String(record.tagId)),
    folders: (record) => !dangling.has(String(record.id)),
    folderItems: (record) => inFolder(record, 'folderId'),
    links: (record) => inFolder(record, 'folderId'),
  };
  const adapt: Partial<Record<SyncCollection, CollectionInput['adapt']>> = {
    importBatches: (record, local) =>
      guardBatch(
        record as unknown as ImportBatch,
        local as ImportBatch | undefined,
        context.deviceId,
      ) as AnyRecord | null,
    folders: (record, local) => {
      const mapped = (local as Folder | undefined)?.githubList;
      const remote = record.githubList as Folder['githubList'];
      const stripped = remote === null || isListMarker(remote);
      return stripped && mapped?.isPrivate === true && !isListMarker(mapped)
        ? { ...record, githubList: mapped }
        : record;
    },
  };
  return { storable, adapt };
}

/** The puts and deletes that bring this device to the merged data. */
export function planLocalWrites(
  current: UserDataSnapshot,
  read: UserDataSnapshot,
  merged: { readonly final: SyncData; readonly removed: KeysByCollection },
  context: PlanContext,
): LocalPlan {
  const saved = namedSaved(merged.final, current, context.rows);
  const resolved: SyncData = { ...merged.final, savedRepos: saved.records };
  const rules = rulesFor(merged.final, context);
  const planned = SYNC_COLLECTIONS.map(
    (collection) =>
      [
        collection,
        planCollection({
          collection,
          current: recordsOf(current, collection),
          read: recordsOf(read, collection),
          final: recordsOf(resolved, collection),
          removed: merged.removed[collection],
          frozen: collection === 'notes' ? (context.waitingNotes ?? new Set()) : new Set(),
          now: context.now,
          storable: rules.storable[collection] ?? (() => true),
          adapt: rules.adapt[collection] ?? ((record) => record),
        }),
      ] as const,
  );
  const by = <K extends 'puts' | 'deletes' | 'touched'>(field: K) =>
    Object.fromEntries(
      planned.map(([collection, plan]) => [collection, plan[field]]),
    ) as unknown as ByCollection<ReturnType<typeof planCollection>[K]>;
  return {
    puts: by('puts'),
    deletes: by('deletes'),
    touched: by('touched'),
    unnamed: saved.unnamed,
  };
}

/** How many records the plan writes or deletes. */
export function planSize(plan: LocalPlan): number {
  return SYNC_COLLECTIONS.reduce(
    (sum, collection) => sum + plan.puts[collection].length + plan.deletes[collection].length,
    0,
  );
}
