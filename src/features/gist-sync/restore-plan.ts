// What a restore of a sync backup writes (third fix round; re-review 2 M-3, R3-11 to R3-13). The
// backup's records come back as this device's edits made now, so they win by last write wins (and
// by their vectors, for notes) once the sync is on again, and reach the other devices; the
// deletion guard there counts what the restore ends. Only records whose content differs from the
// current one are restamped (R3-12): a record the restore does not change keeps its current
// version, so an edit another device made since is not beaten by a restore that never touched it.
// A current record the backup lacks ends (a tombstone stamped now) when this device created or
// last changed it (round 3 review M3-2); one another device created or changed stays alive, so
// a restore never deletes what other devices added since. A folder or tag of this device that
// holds another device's live item (a subfolder, membership, link or tagging) stays alive too, with
// every folder above it (follow-up review F-1), so the merge never ends that item. "Last changed"
// is the last stamp: a merge repair this device made counts as its change (F-2). Also kept:
// - import batches: they stay as they are, never restamped (who wrote a batch is what the batch
//   guard and the undo check, batch-guard.ts);
// - a tag whose name a backup tag holds under another id, and its taggings: they leave the device,
//   since the `&normalized` index covers tombstones too; the merge's one-tag-per-name rule settles
//   it with the other devices (merge-tags.ts).
// Conflict copies are never touched (R3-11).
import type { UserDataSnapshot } from '@/features/export-import/user-data-snapshot';
import type { ExportFile, SyncMeta, Tag } from '@/shared/db/types';
import { liveMeta, tombstoneMeta, type WriteMeta } from '@/shared/sync-meta/sync-meta';
import { stableStringify } from './lww';
import { KEY_OF, type SyncCollection } from './sync-data';

type AnyRecord = SyncMeta & Readonly<Record<string, unknown>>;

/** The collections a restore writes: every user collection but import batches. */
export const RESTORED_COLLECTIONS: readonly SyncCollection[] = [
  'tags',
  'repoTags',
  'notes',
  'followUps',
  'folders',
  'folderItems',
  'links',
  'savedRepos',
];

/** What a record says, without its stamp: equal content means the restore changes nothing. */
function contentOf(record: AnyRecord): string {
  const fields = Object.entries(record).filter(
    ([key]) => key !== 'updatedAt' && key !== 'deviceId' && key !== 'deletedAt',
  );
  return stableStringify({ ...Object.fromEntries(fields), deleted: record.deletedAt !== null });
}

function ended(collection: SyncCollection, record: AnyRecord, meta: WriteMeta): AnyRecord {
  const stamp = tombstoneMeta(meta, record);
  // A note tombstone keeps no text (note-store.ts).
  return collection === 'notes' ? { ...record, ...stamp, body: '' } : { ...record, ...stamp };
}

function restamped(record: AnyRecord, current: AnyRecord | undefined, meta: WriteMeta) {
  const previous = current ?? record;
  return record.deletedAt === null
    ? { ...record, ...liveMeta(meta, previous) }
    : { ...record, ...tombstoneMeta(meta, previous) };
}

function planCollection(
  collection: SyncCollection,
  current: readonly AnyRecord[],
  backup: readonly AnyRecord[],
  context: {
    readonly meta: WriteMeta;
    readonly dropped: ReadonlySet<string>;
    /** Keys of this device's records another device still needs alive (F-1). */
    readonly needed: ReadonlySet<string>;
  },
): readonly AnyRecord[] {
  const keyOf = KEY_OF[collection];
  const now = new Map(current.map((record) => [keyOf(record), record]));
  const restored = backup.map((record) => {
    const was = now.get(keyOf(record));
    return was !== undefined && contentOf(was) === contentOf(record)
      ? was
      : restamped(record, was, context.meta);
  });
  const inBackup: ReadonlySet<string> = new Set(backup.map(keyOf));
  const extra = current
    .filter((record) => !inBackup.has(keyOf(record)) && !context.dropped.has(keyOf(record)))
    .map((record) =>
      // M3-2: only this device's own later records end; another device's stay alive.
      record.deletedAt === null &&
      record.deviceId === context.meta.deviceId &&
      !context.needed.has(keyOf(record))
        ? ended(collection, record, context.meta)
        : record,
    );
  return [...restored, ...extra];
}

/** Current tags the backup's names push out, and their taggings, by collection key. */
function droppedKeys(current: UserDataSnapshot, file: ExportFile) {
  const names: ReadonlySet<string> = new Set(file.tags.map((tag) => tag.normalized));
  const ids: ReadonlySet<string> = new Set(file.tags.map((tag) => tag.id));
  const tags = current.tags.filter((tag: Tag) => !ids.has(tag.id) && names.has(tag.normalized));
  const tagIds: ReadonlySet<string> = new Set(tags.map((tag) => tag.id));
  return {
    tags: new Set(tags.map((tag) => tag.id)),
    repoTags: new Set(
      current.repoTags
        .filter((tagging) => tagIds.has(tagging.tagId))
        .map((tagging) => `${String(tagging.repoId)}:${tagging.tagId}`),
    ),
  };
}

/**
 * Follow-up review F-1: the folders and tags another device still needs alive: those that hold
 * another device's live subfolder, membership, link or tagging, and every folder above them.
 * Ending one would let the merge end the other device's items on every device.
 */
function neededKeys(current: UserDataSnapshot, deviceId: string) {
  const foreign = <T extends SyncMeta>(records: readonly T[]) =>
    records.filter((record) => record.deletedAt === null && record.deviceId !== deviceId);
  const direct = [
    ...foreign(current.folders).map((f) => f.parentId),
    ...foreign(current.folderItems).map((i) => i.folderId),
    ...foreign(current.links).map((l) => l.folderId),
  ].flatMap((id) => (id === null ? [] : [id]));
  const parents = new Map(current.folders.map((f) => [f.id, f.parentId]));
  const climb = (id: string, seen: ReadonlySet<string>): ReadonlySet<string> => {
    const parent = parents.get(id) ?? null;
    return parent === null || seen.has(parent) ? seen : climb(parent, new Set([...seen, parent]));
  };
  const folders = direct.reduce<ReadonlySet<string>>(
    (seen, id) => (seen.has(id) ? seen : climb(id, new Set([...seen, id]))),
    new Set(),
  );
  return { folders, tags: new Set(foreign(current.repoTags).map((t) => t.tagId)) };
}

/** The records of each restored collection after the restore; see the file comment. */
export function planRestore(
  current: UserDataSnapshot,
  file: ExportFile,
  meta: WriteMeta,
): Readonly<Partial<Record<SyncCollection, readonly AnyRecord[]>>> {
  const dropped = droppedKeys(current, file);
  const needed = neededKeys(current, meta.deviceId);
  return Object.fromEntries(
    RESTORED_COLLECTIONS.map((collection) => [
      collection,
      planCollection(
        collection,
        current[collection] as unknown as readonly AnyRecord[],
        file[collection] as unknown as readonly AnyRecord[],
        {
          meta,
          dropped:
            collection === 'tags' || collection === 'repoTags' ? dropped[collection] : new Set(),
          needed:
            collection === 'folders' || collection === 'tags' ? needed[collection] : new Set(),
        },
      ),
    ]),
  );
}
