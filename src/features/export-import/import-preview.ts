// The preview of an import (FR-05, T3.12) and the plan the import writes come from one pure
// function, so the counts the user confirms are what the import does. Merge: last write wins per
// record (import-merge.ts), tags matched by name first, and nothing local is removed. Replace:
// the file becomes the user data, and the local records it lacks are removed. Either way the
// records keep the stamps of the file. The preview also counts the repositories the file's live
// records refer to that the corpus does not hold yet: they show after the next sync or refresh.
import type { RepoOrganizerDb } from '@/shared/db/db';
import type {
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
import { IMPORT_STORAGE_ERROR, type ImportError } from './import-errors';
import { compareMeta, mergeByKey, unifyTags, type KeyedMerge } from './import-merge';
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
  /** Replace only: local records the file does not have. */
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
  /** Merge: folders whose place or name the tree repair changes after the merge (FR-18). */
  readonly treeRepairs: number;
}

export interface ImportPlan {
  readonly preview: ImportPreview;
  /** The records to put. */
  readonly writes: UserDataSnapshot;
  /** Replace: every user table is cleared before the writes. */
  readonly clearFirst: boolean;
}

type Counts = Readonly<Record<UserDataCollection, CollectionPreview>>;

interface PlannedWrites {
  readonly writes: UserDataSnapshot;
  readonly counts: Counts;
}

const tagKey = (tag: Tag) => tag.id;
const repoTagKey = (record: RepoTag) => `${String(record.repoId)}:${record.tagId}`;
const noteKey = (note: Note) => String(note.repoId);
const linkKey = (link: Link) => link.id;
const savedKey = (saved: SavedRepo) => String(saved.repoId);
const batchKey = (batch: ImportBatch) => batch.id;

function mergeCounts<T>(merged: KeyedMerge<T>): CollectionPreview {
  return { added: merged.added, updated: merged.updated, unchanged: merged.unchanged, removed: 0 };
}

function planMerge(current: UserDataSnapshot, incoming: UserDataSnapshot): PlannedWrites {
  const unified = unifyTags(current.tags, incoming.tags);
  const movedTags = incoming.repoTags.map((record) => {
    const tagId = unified.idMap.get(record.tagId) ?? record.tagId;
    return tagId === record.tagId ? record : { ...record, tagId };
  });
  const tags = mergeByKey(current.tags, unified.tags, tagKey);
  const repoTags = mergeByKey(current.repoTags, movedTags, repoTagKey);
  const notes = mergeByKey(current.notes, incoming.notes, noteKey);
  const links = mergeByKey(current.links, incoming.links, linkKey);
  const savedRepos = mergeByKey(current.savedRepos, incoming.savedRepos, savedKey);
  const importBatches = mergeByKey(current.importBatches, incoming.importBatches, batchKey);
  return {
    writes: {
      ...{ tags: tags.writes, repoTags: repoTags.writes, notes: notes.writes },
      links: links.writes,
      savedRepos: savedRepos.writes,
      importBatches: importBatches.writes,
    },
    counts: {
      ...{ tags: mergeCounts(tags), repoTags: mergeCounts(repoTags), notes: mergeCounts(notes) },
      links: mergeCounts(links),
      savedRepos: mergeCounts(savedRepos),
      importBatches: mergeCounts(importBatches),
    },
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
    counts: {
      tags: replaceCounts(current.tags, incoming.tags, tagKey),
      repoTags: replaceCounts(current.repoTags, incoming.repoTags, repoTagKey),
      notes: replaceCounts(current.notes, incoming.notes, noteKey),
      links: replaceCounts(current.links, incoming.links, linkKey),
      savedRepos: replaceCounts(current.savedRepos, incoming.savedRepos, savedKey),
      importBatches: replaceCounts(current.importBatches, incoming.importBatches, batchKey),
    },
  };
}

function liveRecords(snapshot: UserDataSnapshot): UserDataSnapshot {
  return {
    tags: snapshot.tags.filter(isLive),
    repoTags: snapshot.repoTags.filter(isLive),
    notes: snapshot.notes.filter(isLive),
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
      treeRepairs: 0,
    },
    writes: planned.writes,
    clearFirst: mode === 'replace',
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
