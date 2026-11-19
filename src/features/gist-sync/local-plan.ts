// What a Gist merge writes on this device (PRD 3.7, T8.06), planned against the user data as it
// is now, read again inside the write transaction. A merged record is put when this device lacks
// it or holds an older version. A local record that changed since the merge read it (an edit made
// while the sync was on the network) is left as it is, never overwritten or deleted, and the next
// sync sends it. Three rules of the device apply on top:
// - one tag per name: of the tags the merge keeps for one name, only the one `nameKeeper` picks is
//   stored (the `&normalized` index covers tombstones too); the others leave the device, and so
//   do the taggings of tags it does not store;
// - a saved repository arrives without a private name: it takes the name from this device's
//   `repos` row or its own saved record, and one this device cannot name waits in the gist;
// - a key the merge dropped (an old tombstone, a tagging without its tag) leaves the device while
//   the local record is a tombstone or has lost its tag too.
import type { UserDataSnapshot } from '@/features/export-import/user-data-snapshot';
import type { Repo, SavedRepo, SyncMeta, Tag } from '@/shared/db/types';
import { compareSyncMeta } from '@/shared/sync-meta/sync-meta';
import { sameRecord } from './lww';
import type { KeysByCollection } from './merge';
import { nameKeeper } from './merge-tags';
import { KEY_OF, SYNC_COLLECTIONS, type SyncCollection, type SyncData } from './sync-data';

type AnyRecord = SyncMeta & Readonly<Record<string, unknown>>;

export interface LocalPlan {
  readonly puts: Readonly<Record<SyncCollection, readonly AnyRecord[]>>;
  /** Local records to delete, as they are now. */
  readonly deletes: Readonly<Record<SyncCollection, readonly AnyRecord[]>>;
  /** Saved repositories this device cannot name yet. */
  readonly unnamed: number;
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
  /** Whether a merged record may be stored here. */
  readonly storable: (record: AnyRecord) => boolean;
  /** Whether a dropped key's local record leaves the device. */
  readonly dropLocal: (record: AnyRecord) => boolean;
}

function planCollection(input: CollectionInput) {
  const keyOf = KEY_OF[input.collection];
  const current = new Map(input.current.map((record) => [keyOf(record), record]));
  const read = new Map(input.read.map((record) => [keyOf(record), record]));
  /** The local record is as the merge read it: no edit landed in between. */
  const untouched = (key: string) => {
    const now = current.get(key);
    const was = read.get(key);
    return now === undefined ? was === undefined : was !== undefined && sameRecord(was, now);
  };
  const puts = input.final.filter((record) => {
    const key = keyOf(record);
    const local = current.get(key);
    const newer =
      local === undefined || (!sameRecord(local, record) && compareSyncMeta(local, record) <= 0);
    return input.storable(record) && newer && untouched(key);
  });
  const unstorable = input.final.flatMap((record) => {
    const local = current.get(keyOf(record));
    return local !== undefined && !input.storable(record) && untouched(keyOf(record))
      ? [local]
      : [];
  });
  const dropped = input.removed.flatMap((key) => {
    const local = current.get(key);
    return local !== undefined && input.dropLocal(local) && untouched(key) ? [local] : [];
  });
  return { puts, deletes: [...unstorable, ...dropped] };
}

function namedSaved(
  final: SyncData,
  current: UserDataSnapshot,
  rows: ReadonlyMap<number, Repo>,
): { readonly records: readonly SavedRepo[]; readonly unnamed: number } {
  const local = new Map(current.savedRepos.map((record) => [record.repoId, record]));
  const named = final.savedRepos.map((record) => {
    const fullName =
      record.fullName ?? rows.get(record.repoId)?.fullName ?? local.get(record.repoId)?.fullName;
    return fullName === undefined ? null : { ...record, fullName };
  });
  const records = named.flatMap((record) => (record === null ? [] : [record]));
  return { records, unnamed: named.length - records.length };
}

/** The puts and deletes that bring this device to the merged data. */
export function planLocalWrites(
  current: UserDataSnapshot,
  read: UserDataSnapshot,
  merged: { readonly final: SyncData; readonly removed: KeysByCollection },
  rows: ReadonlyMap<number, Repo>,
): LocalPlan {
  const { final, removed } = merged;
  const tagIds = storableTags(final.tags);
  const finalTagIds: ReadonlySet<string> = new Set(final.tags.map((tag) => tag.id));
  const saved = namedSaved(final, current, rows);
  const resolved: SyncData = { ...final, savedRepos: saved.records };
  const planned = SYNC_COLLECTIONS.map((collection) => {
    const rules = {
      tags: (record: AnyRecord) => tagIds.has(String(record.id)),
      repoTags: (record: AnyRecord) => tagIds.has(String(record.tagId)),
    } as const;
    const storable =
      collection === 'tags' || collection === 'repoTags' ? rules[collection] : () => true;
    const dropLocal = (record: AnyRecord) =>
      record.deletedAt !== null ||
      (collection === 'repoTags' && !finalTagIds.has(String(record.tagId)));
    const plan = planCollection({
      collection,
      current: recordsOf(current, collection),
      read: recordsOf(read, collection),
      final: recordsOf(resolved, collection),
      removed: removed[collection],
      storable,
      dropLocal,
    });
    return [collection, plan] as const;
  });
  const by = (field: 'puts' | 'deletes') =>
    Object.fromEntries(
      planned.map(([collection, plan]) => [collection, plan[field]]),
    ) as unknown as Record<SyncCollection, readonly AnyRecord[]>;
  return { puts: by('puts'), deletes: by('deletes'), unnamed: saved.unnamed };
}

/** How many records the plan writes or deletes. */
export function planSize(plan: LocalPlan): number {
  return SYNC_COLLECTIONS.reduce(
    (sum, collection) => sum + plan.puts[collection].length + plan.deletes[collection].length,
    0,
  );
}
