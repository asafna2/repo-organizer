// The data that Gist sync moves between devices (PRD 3.7, FR-13): every user record of the export
// file, tombstones included, and `devices: { [deviceId]: { lastSyncedAt } }`. Never the token,
// settings, GitHub metadata beyond `repoRefs`, the undo log, the Lists outbox or snapshot, note
// versions or fork status. A private repository's `fullName` is never in it: a `repoRefs` entry
// and a saved repository (FR-19) carry `fullName: null` instead, and the other device maps them by
// `id` after its own sync. Each collection is kept sorted by key, so equal data is equal text.
import type {
  FollowUp,
  Folder,
  FolderItem,
  ImportBatch,
  IsoDateTime,
  Link,
  Note,
  RepoTag,
  SavedRepo,
  SyncMeta,
  Tag,
} from '@/shared/db/types';

export interface GistRepoRef {
  readonly id: number;
  readonly nodeId: string | null;
  /** null for a private repository, or one whose privacy this device does not know. */
  readonly fullName: string | null;
}

/** A saved repository as the payload carries it: no name when it is private or unknown. */
export interface GistSavedRepo extends Omit<SavedRepo, 'fullName'> {
  readonly fullName: string | null;
}

export interface DeviceSeen {
  readonly lastSyncedAt: IsoDateTime;
}

export interface SyncRecords {
  readonly tags: readonly Tag[];
  readonly repoTags: readonly RepoTag[];
  readonly notes: readonly Note[];
  readonly followUps: readonly FollowUp[];
  readonly folders: readonly Folder[];
  readonly folderItems: readonly FolderItem[];
  readonly links: readonly Link[];
  readonly savedRepos: readonly GistSavedRepo[];
  readonly importBatches: readonly ImportBatch[];
}

export interface SyncData extends SyncRecords {
  readonly repoRefs: readonly GistRepoRef[];
  readonly devices: Readonly<Record<string, DeviceSeen>>;
}

export type SyncCollection = keyof SyncRecords;

export const SYNC_COLLECTIONS: readonly SyncCollection[] = [
  'tags',
  'repoTags',
  'notes',
  'followUps',
  'folders',
  'folderItems',
  'links',
  'savedRepos',
  'importBatches',
];

export const EMPTY_SYNC_DATA: SyncData = {
  repoRefs: [],
  tags: [],
  repoTags: [],
  notes: [],
  followUps: [],
  folders: [],
  folderItems: [],
  links: [],
  savedRepos: [],
  importBatches: [],
  devices: {},
};

type Keyed = SyncMeta & Readonly<Record<string, unknown>>;

const byId = (record: Keyed) => String(record.id);
const byRepo = (record: Keyed) => String(record.repoId);

/** The key of a record in its collection, as text. */
export const KEY_OF: Readonly<Record<SyncCollection, (record: Keyed) => string>> = {
  tags: byId,
  repoTags: (record) => `${String(record.repoId)}:${String(record.tagId)}`,
  notes: byRepo,
  followUps: byRepo,
  folders: byId,
  folderItems: (record) => `${String(record.folderId)}:${String(record.repoId)}`,
  links: byId,
  savedRepos: byRepo,
  importBatches: byId,
};

/** The key of a record of `collection`. */
export function keyOf(collection: SyncCollection, record: SyncMeta): string {
  return KEY_OF[collection](record as Keyed);
}

/** A locale-free order of text. */
export function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** The records in key order. */
export function sortByKey<T extends SyncMeta>(
  collection: SyncCollection,
  records: readonly T[],
): readonly T[] {
  return records.toSorted((a, b) => compareText(keyOf(collection, a), keyOf(collection, b)));
}

/** The data with every collection in key order and the repository references by id. */
export function sortSyncData(data: SyncData): SyncData {
  const sorted = Object.fromEntries(
    SYNC_COLLECTIONS.map((collection) => [
      collection,
      sortByKey(collection, data[collection] as readonly SyncMeta[]),
    ]),
  ) as unknown as SyncRecords;
  return {
    ...sorted,
    repoRefs: data.repoRefs.toSorted((a, b) => a.id - b.id),
    devices: Object.fromEntries(
      Object.entries(data.devices).toSorted(([a], [b]) => compareText(a, b)),
    ),
  };
}
