// The preview of an import (FR-05, T3.12) and the plan the import writes come from one pure
// function, so the counts the user confirms are what the import does. Merge: last write wins per
// record (import-merge.ts; a follow-up date per repository, T5.08); tags by id first, then by
// name for ids this device lacks, and two tags with one name keep the smaller id (import-tags.ts,
// review M1); an owner keeps no URL twice (import-links.ts, review M2). Folders (T4.09) merge
// like tags, matched by name and place first (import-folders.ts), so folder links reach the link
// rules under the folder they end up in; the folders the tree repair changes afterwards are part
// of the plan, counted in the preview.
// Replace: the file becomes the user data, and the local records it lacks are removed. The
// records keep the stamps of the file, except those a merge rule or the tree repair changes: the
// plan lists them unstamped, and the import stamps them as changes of this device. The preview
// also counts the repositories the file's live records refer to that the corpus does not hold
// yet: they show after the next sync or refresh.
import type { RepoOrganizerDb } from '@/shared/db/db';
import type {
  Folder,
  FolderItem,
  FollowUp,
  ImportBatch,
  IsoDateTime,
  Link,
  Note,
  RepoTag,
  SavedRepo,
  SyncMeta,
  Tag,
} from '@/shared/db/types';
import { err, ok, type Result } from '@/shared/result';
import { isLive } from '@/shared/sync-meta/sync-meta';
import type { ParsedExportFile } from './export-file-schema';
import { countCrowdedOwners, itemKey } from './export-file-integrity';
import { IMPORT_STORAGE_ERROR, type ImportError } from './import-errors';
import { planFolderMerge } from './import-folders';
import { planLinkMerge } from './import-links';
import { compareMeta, mergeByKey, type KeyedMerge } from './import-merge';
import { planTagMerge } from './import-tags';
import {
  readUserData,
  referencedRepoIds,
  userDataTables,
  type UserDataCollection,
  type UserDataSnapshot,
} from './user-data-snapshot';

export type ImportMode = 'merge' | 'replace';

export interface CollectionPreview {
  readonly added: number;
  readonly updated: number;
  readonly unchanged: number;
  /**
   * Local records the import removes: in a replace, those the file does not have; in a merge, the
   * tags merged into a tag with their name, and their taggings (review M1).
   */
  readonly removed: number;
}

export interface ImportPreview {
  readonly mode: ImportMode;
  readonly sourceVersion: 1 | 2;
  readonly exportedAt: IsoDateTime;
  readonly appVersion: string;
  readonly collections: Readonly<Record<UserDataCollection, CollectionPreview>>;
  /** Repositories the file's live records refer to that are not in the corpus yet. */
  readonly unknownRepos: number;
  /** Merge: tags merged into another tag with their name, the smaller id kept (review M1). */
  readonly mergedTags: number;
  /** Merge: links ended because their owner has their URL under a smaller id (review M2). */
  readonly duplicateLinks: number;
  /** Merge: folders whose place or name the tree repair changes after the merge (FR-18). */
  readonly treeRepairs: number;
  /**
   * Repositories and folders left with more than 50 live links (Phase 4 review M5): a merge may
   * pass the cap (PRD 3.7), and a file may hold such data; adding a link there is refused.
   */
  readonly crowdedLinkOwners: number;
}

/** Records a merge rule changes: the import stamps them as changes of this device. */
export interface ImportRestamp {
  readonly liveTags: readonly Tag[];
  readonly liveRepoTags: readonly RepoTag[];
  readonly endedRepoTags: readonly RepoTag[];
  readonly endedLinks: readonly Link[];
}

/** Records a merge removes: tags merged into another tag with their name, with their taggings. */
export interface ImportRemovals {
  readonly tags: readonly string[];
  readonly repoTags: readonly (readonly [number, string])[];
}

export interface ImportPlan {
  readonly preview: ImportPreview;
  /** The records to put. */
  readonly writes: UserDataSnapshot;
  /** Replace: every user table is cleared before the writes. */
  readonly clearFirst: boolean;
  /** Merge: removed before the writes. */
  readonly removals: ImportRemovals;
  /** Merge: put after the writes, with stamps of this device. */
  readonly restamp: ImportRestamp;
  /** Merge: folders the tree repair changes, unstamped; the import stamps and writes them last. */
  readonly repaired: readonly Folder[];
}

type Counts = Readonly<Record<UserDataCollection, CollectionPreview>>;

interface PlannedWrites {
  readonly writes: UserDataSnapshot;
  readonly counts: Counts;
  readonly removals: ImportRemovals;
  readonly restamp: ImportRestamp;
  readonly mergedTags: number;
  readonly repaired: readonly Folder[];
  readonly crowdedLinkOwners: number;
}

const NO_REMOVALS: ImportRemovals = { tags: [], repoTags: [] };
const NO_RESTAMP: ImportRestamp = {
  liveTags: [],
  liveRepoTags: [],
  endedRepoTags: [],
  endedLinks: [],
};

const tagKey = (tag: Tag) => tag.id;
const repoTagKey = (record: RepoTag) => `${String(record.repoId)}:${record.tagId}`;
const noteKey = (note: Note) => String(note.repoId);
const followUpKey = (followUp: FollowUp) => String(followUp.repoId);
const folderKey = (folder: Folder) => folder.id;
const folderItemKey = (item: FolderItem) => itemKey(item);
const linkKey = (link: Link) => link.id;
const savedKey = (saved: SavedRepo) => String(saved.repoId);
const batchKey = (batch: ImportBatch) => batch.id;

function mergeCounts<T>(merged: KeyedMerge<T>): CollectionPreview {
  return { added: merged.added, updated: merged.updated, unchanged: merged.unchanged, removed: 0 };
}

function planMerge(current: UserDataSnapshot, incoming: UserDataSnapshot): PlannedWrites {
  const tags = planTagMerge(current, incoming);
  const notes = mergeByKey(current.notes, incoming.notes, noteKey);
  const followUps = mergeByKey(current.followUps, incoming.followUps, followUpKey);
  // The file's folder links come back moved onto the local folders their folders merged into.
  const tree = planFolderMerge(current, incoming);
  const links = planLinkMerge(current.links, tree.links);
  const savedRepos = mergeByKey(current.savedRepos, incoming.savedRepos, savedKey);
  const importBatches = mergeByKey(current.importBatches, incoming.importBatches, batchKey);
  return {
    writes: {
      ...{ tags: tags.tags, repoTags: tags.repoTags, notes: notes.writes },
      followUps: followUps.writes,
      ...{ folders: tree.folders.writes, folderItems: tree.folderItems.writes },
      links: links.links,
      savedRepos: savedRepos.writes,
      importBatches: importBatches.writes,
    },
    counts: {
      ...{ tags: tags.counts.tags, repoTags: tags.counts.repoTags, notes: mergeCounts(notes) },
      followUps: mergeCounts(followUps),
      ...{ folders: mergeCounts(tree.folders), folderItems: mergeCounts(tree.folderItems) },
      links: links.counts,
      savedRepos: mergeCounts(savedRepos),
      importBatches: mergeCounts(importBatches),
    },
    removals: { tags: tags.removedTags, repoTags: tags.removedRepoTags },
    restamp: {
      ...{ liveTags: tags.revivedTags, liveRepoTags: tags.movedRepoTags },
      ...{ endedRepoTags: tags.endedRepoTags, endedLinks: links.endedLinks },
    },
    mergedTags: tags.removedTags.length,
    repaired: tree.repaired,
    crowdedLinkOwners: links.crowdedOwners,
  };
}

function replaceCounts<T extends SyncMeta>(
  local: readonly T[],
  incoming: readonly T[],
  keyOf: (record: T) => string,
): CollectionPreview {
  const localByKey = new Map(local.map((record) => [keyOf(record), record]));
  const incomingKeys: ReadonlySet<string> = new Set(incoming.map(keyOf));
  const sameVersion = incoming.filter((record) => {
    const current = localByKey.get(keyOf(record));
    return current !== undefined && compareMeta(record, current) === 0;
  }).length;
  const kept = incoming.filter((record) => localByKey.has(keyOf(record))).length;
  return {
    added: incoming.length - kept,
    updated: kept - sameVersion,
    unchanged: sameVersion,
    removed: local.filter((record) => !incomingKeys.has(keyOf(record))).length,
  };
}

function planReplace(current: UserDataSnapshot, incoming: UserDataSnapshot): PlannedWrites {
  return {
    writes: incoming,
    removals: NO_REMOVALS,
    restamp: NO_RESTAMP,
    mergedTags: 0,
    counts: {
      tags: replaceCounts(current.tags, incoming.tags, tagKey),
      repoTags: replaceCounts(current.repoTags, incoming.repoTags, repoTagKey),
      notes: replaceCounts(current.notes, incoming.notes, noteKey),
      followUps: replaceCounts(current.followUps, incoming.followUps, followUpKey),
      folders: replaceCounts(current.folders, incoming.folders, folderKey),
      folderItems: replaceCounts(current.folderItems, incoming.folderItems, folderItemKey),
      links: replaceCounts(current.links, incoming.links, linkKey),
      savedRepos: replaceCounts(current.savedRepos, incoming.savedRepos, savedKey),
      importBatches: replaceCounts(current.importBatches, incoming.importBatches, batchKey),
    },
    // The file's own tree passed its checks, and replace writes nothing else.
    repaired: [],
    crowdedLinkOwners: countCrowdedOwners(incoming.links),
  };
}

function liveRecords(snapshot: UserDataSnapshot): UserDataSnapshot {
  return {
    tags: snapshot.tags.filter(isLive),
    repoTags: snapshot.repoTags.filter(isLive),
    notes: snapshot.notes.filter(isLive),
    followUps: snapshot.followUps.filter(isLive),
    folders: snapshot.folders.filter(isLive),
    folderItems: snapshot.folderItems.filter(isLive),
    links: snapshot.links.filter(isLive),
    savedRepos: snapshot.savedRepos.filter(isLive),
    importBatches: snapshot.importBatches.filter(isLive),
  };
}

/** What importing `parsed` into `current` in `mode` writes, and its preview. */
export function planImport(
  current: UserDataSnapshot,
  knownRepoIds: ReadonlySet<number>,
  parsed: ParsedExportFile,
  mode: ImportMode,
): ImportPlan {
  const { file, sourceVersion } = parsed;
  const planned = mode === 'merge' ? planMerge(current, file) : planReplace(current, file);
  const referenced = referencedRepoIds(liveRecords(file));
  return {
    preview: {
      ...{ mode, sourceVersion, exportedAt: file.exportedAt, appVersion: file.appVersion },
      collections: planned.counts,
      unknownRepos: referenced.filter((id) => !knownRepoIds.has(id)).length,
      mergedTags: planned.mergedTags,
      duplicateLinks: planned.restamp.endedLinks.length,
      treeRepairs: planned.repaired.length,
      crowdedLinkOwners: planned.crowdedLinkOwners,
    },
    writes: planned.writes,
    clearFirst: mode === 'replace',
    removals: planned.removals,
    restamp: planned.restamp,
    repaired: planned.repaired,
  };
}

/** The ids of the repositories in the corpus. */
export async function readKnownRepoIds(db: RepoOrganizerDb): Promise<ReadonlySet<number>> {
  return new Set(await db.repos.toCollection().primaryKeys());
}

/** What an import of `parsed` in `mode` would do; reads only. */
export async function previewImport(
  db: RepoOrganizerDb,
  parsed: ParsedExportFile,
  mode: ImportMode,
): Promise<Result<ImportPreview, ImportError>> {
  try {
    return await db.transaction('r', [...userDataTables(db), db.repos], async () => {
      const current = await readUserData(db);
      return ok(planImport(current, await readKnownRepoIds(db), parsed, mode).preview);
    });
  } catch {
    return err(IMPORT_STORAGE_ERROR);
  }
}
