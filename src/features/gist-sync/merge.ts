// T8.04, T8.13, T8.14, T8.15 (PRD 3.7, R7, R25): the merge of two sync states, a pure function of
// its inputs: no clock, no device id, no order dependence. Every record collection is merged per
// key by last write wins (lww.ts): a tombstone takes part like any update, and the members of a
// set (`repoTags`, `folderItems`) and links are records with their own tombstones, so an add on one
// device and a removal on the other meet correctly; whole-file last write wins is never used.
// Saved repositories and import batches (FR-19) merge as whole records: a batch's pending stars
// run only on its origin device (`originDeviceId`), so a batch has one writer at a time. Then the
// rules run on the merged records: tags (merge-tags.ts), folders and `repairTree`
// (merge-folders.ts), links (merge-links.ts). `devices` keeps each device's latest
// `lastSyncedAt`, and `repoRefs` keeps a name over none. With `collectAt`, the tombstones the
// cleanup allows are dropped before the rules (tombstone-gc.ts). The result says which records a
// rule changed (`derived`: the sync stamps them as changes of this device) and which keys it
// dropped (`removed`), next to the tree repairs to show once.
//
// Properties (merge.test.ts): merge(a, b) equals merge(b, a), and a merged state is a fixed
// point: merging it with itself, with nothing or with either input changes nothing.
import type { TreeRepair } from '@/features/folders/folder-tree';
import type { SyncMeta } from '@/shared/db/types';
import { sameRecord, unionByKey } from './lww';
import { normalizeFolders } from './merge-folders';
import { normalizeLinks } from './merge-links';
import { normalizeTags } from './merge-tags';
import {
  KEY_OF,
  SYNC_COLLECTIONS,
  compareText,
  sortSyncData,
  type DeviceSeen,
  type GistRepoRef,
  type GistSavedRepo,
  type SyncCollection,
  type SyncData,
  type SyncRecords,
} from './sync-data';
import { collectTombstones } from './tombstone-gc';

export type KeysByCollection = Readonly<Record<SyncCollection, readonly string[]>>;

export interface MergeOptions {
  /** Drops the tombstones the cleanup allows at this time (tombstone-gc.ts); none without it. */
  readonly collectAt?: number;
}

export interface MergeResult {
  readonly data: SyncData;
  /** Keys of the records a merge rule changed, by collection. */
  readonly derived: KeysByCollection;
  /** Keys the merge dropped (tags of a name another tag kept, their taggings, old tombstones). */
  readonly removed: KeysByCollection;
  readonly repairs: readonly TreeRepair[];
}

type AnyRecords = readonly (SyncMeta & Readonly<Record<string, unknown>>)[];

function recordsOf(data: SyncRecords, collection: SyncCollection): AnyRecords {
  return data[collection] as unknown as AnyRecords;
}

function unionRecords(a: SyncRecords, b: SyncRecords): SyncRecords {
  const union = Object.fromEntries(
    SYNC_COLLECTIONS.map((collection) => [
      collection,
      [
        ...unionByKey(
          recordsOf(a, collection),
          recordsOf(b, collection),
          KEY_OF[collection],
        ).values(),
      ],
    ]),
  ) as unknown as SyncRecords;
  return { ...union, savedRepos: namedSaved(union.savedRepos, [...a.savedRepos, ...b.savedRepos]) };
}

/**
 * Code review H2: a saved repository keeps a name over none, like a repository reference. A
 * device without a `repos` row sends it nameless; the name any version had stays (the smallest,
 * so every order gives the same), and each device leaves private ones out when it pushes.
 */
function namedSaved(
  winners: readonly GistSavedRepo[],
  versions: readonly GistSavedRepo[],
): readonly GistSavedRepo[] {
  const names = Map.groupBy(
    versions.filter((saved) => saved.fullName !== null),
    (saved) => saved.repoId,
  );
  return winners.map((saved) => {
    const known = (names.get(saved.repoId) ?? [])
      .map((v) => v.fullName ?? '')
      .toSorted(compareText);
    return saved.fullName === null && known[0] !== undefined
      ? { ...saved, fullName: known[0] }
      : saved;
  });
}

/** A name over none, then the smaller name and node id: the same answer in any order. */
function betterRef(a: GistRepoRef, b: GistRepoRef): GistRepoRef {
  const pick = (x: string | null, y: string | null) =>
    x === null ? y : y === null ? x : compareText(x, y) <= 0 ? x : y;
  return { id: a.id, nodeId: pick(a.nodeId, b.nodeId), fullName: pick(a.fullName, b.fullName) };
}

function mergeRefs(a: readonly GistRepoRef[], b: readonly GistRepoRef[]) {
  const groups = Map.groupBy([...a, ...b], (ref) => ref.id);
  return [...groups.values()].map((refs) => refs.reduce(betterRef));
}

function mergeDevices(
  a: Readonly<Record<string, DeviceSeen>>,
  b: Readonly<Record<string, DeviceSeen>>,
): Readonly<Record<string, DeviceSeen>> {
  const entries = Map.groupBy([...Object.entries(a), ...Object.entries(b)], ([id]) => id);
  return Object.fromEntries(
    [...entries].map(([id, seen]) => {
      const latest = seen
        .map(([, value]) => value.lastSyncedAt)
        .reduce((x, y) => (Date.parse(x) >= Date.parse(y) ? x : y));
      return [id, { lastSyncedAt: latest }];
    }),
  );
}

function applyRules(records: SyncRecords) {
  const tagged = normalizeTags(records);
  const foldered = normalizeFolders(records);
  const merged: SyncRecords = {
    ...records,
    tags: tagged.tags,
    repoTags: tagged.repoTags,
    folders: foldered.folders,
    folderItems: foldered.folderItems,
    links: normalizeLinks(foldered.links),
  };
  return { records: merged, repairs: foldered.repairs };
}

function diffKeys(before: SyncRecords, after: SyncRecords) {
  const per = SYNC_COLLECTIONS.map((collection) => {
    const keyOf = KEY_OF[collection];
    const old = new Map(recordsOf(before, collection).map((record) => [keyOf(record), record]));
    const now = recordsOf(after, collection);
    const kept: ReadonlySet<string> = new Set(now.map(keyOf));
    const derived = now
      .filter((record) => {
        const previous = old.get(keyOf(record));
        return previous === undefined || !sameRecord(previous, record);
      })
      .map(keyOf)
      .toSorted(compareText);
    const removed = [...old.keys()].filter((key) => !kept.has(key)).toSorted(compareText);
    return { collection, derived, removed };
  });
  const by = (field: 'derived' | 'removed') =>
    Object.fromEntries(
      per.map((entry) => [entry.collection, entry[field]]),
    ) as unknown as KeysByCollection;
  return { derived: by('derived'), removed: by('removed') };
}

/** The merge of two sync states; see the file comment. */
export function mergeSyncData(a: SyncData, b: SyncData, options: MergeOptions = {}): MergeResult {
  const union = unionRecords(a, b);
  const devices = mergeDevices(a.devices, b.devices);
  const collected =
    options.collectAt === undefined
      ? { ...union, repoRefs: [], devices }
      : collectTombstones({ ...union, repoRefs: [], devices }, options.collectAt);
  const { records, repairs } = applyRules(collected);
  const { derived, removed } = diffKeys(union, records);
  const data = sortSyncData({
    ...records,
    repoRefs: mergeRefs(a.repoRefs, b.repoRefs),
    devices: collected.devices,
  });
  return { data, derived, removed, repairs };
}
