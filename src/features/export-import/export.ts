// The export (FR-05, T3.11, T3.21, T4.09, T5.08): every user record of the Phase 3 tables, the
// Phase 4 folder tables and the Phase 5 follow-ups, tombstones included (an import restores them exactly, and Gist sync
// needs them later), as a version 2 export file. Deterministic: each collection is sorted by its key with a locale-free order, and
// each record passes its store's schema again, which also puts its fields in schema order; the
// same data therefore gives the same text, whatever order it was written in. Only IndexedDB user
// data and `repoRefs` (id, node id and full name) go in: never the token, settings or other
// GitHub metadata, which live elsewhere.
import type { z } from 'zod';
import { folderItemRecordSchema, folderRecordSchema } from '@/features/folders/folder-schema';
import { followUpRecordSchema } from '@/features/follow-ups/follow-up-schema';
import { linkRecordSchema } from '@/features/links/link-schema';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { ExportFile, FolderItem, IsoDateTime, RepoRef, RepoTag } from '@/shared/db/types';
import {
  importBatchRecordSchema,
  noteRecordSchema,
  repoTagRecordSchema,
  savedRepoRecordSchema,
  tagRecordSchema,
} from '@/shared/db/user-schema';
import type { MessageKey } from '@/shared/i18n/en';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import { err, ok, type Result } from '@/shared/result';
import { systemClock, type Clock } from '@/shared/time/clock';
import {
  CHARS_PER_MB,
  EXPORT_FORMAT,
  EXPORT_SCHEMA_VERSION,
  MAX_IMPORT_MB,
  repoRefSchema,
} from './export-file-schema';
import type { ExportCollection } from './import-errors';
import {
  readUserData,
  referencedRepoIds,
  userDataTables,
  type UserDataSnapshot,
} from './user-data-snapshot';

export interface ExportOptions {
  /** The extension version, from the manifest. */
  readonly appVersion: string;
  readonly clock?: Clock;
  readonly logger?: Logger;
}

export interface ExportMeta {
  readonly exportedAt: IsoDateTime;
  readonly appVersion: string;
}

export type ExportError =
  | { readonly code: 'storage'; readonly messageKey: MessageKey }
  | {
      readonly code: 'invalid-data';
      readonly collection: ExportCollection;
      readonly messageKey: MessageKey;
    };

const STORAGE_ERROR: ExportError = { code: 'storage', messageKey: 'errors.export.storage' };

/** A stored record failed its schema; caught below and returned as `invalid-data`. */
class InvalidExportData extends Error {
  constructor(readonly collection: ExportCollection) {
    super('A stored user record failed its schema.');
  }
}

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const byId = (a: { readonly id: string }, b: { readonly id: string }) => byText(a.id, b.id);
const byRepoId = (a: { readonly repoId: number }, b: { readonly repoId: number }) =>
  a.repoId - b.repoId;
const byRepoTag = (a: RepoTag, b: RepoTag) => a.repoId - b.repoId || byText(a.tagId, b.tagId);
const byItem = (a: FolderItem, b: FolderItem) =>
  byText(a.folderId, b.folderId) || a.repoId - b.repoId;
const byRefId = (a: RepoRef, b: RepoRef) => a.id - b.id;

function canonical<T>(
  collection: ExportCollection,
  schema: z.ZodType<T>,
  records: readonly T[],
  compare: (a: T, b: T) => number,
): readonly T[] {
  const parsed = records.map((record) => {
    const result = schema.safeParse(record);
    if (!result.success) {
      throw new InvalidExportData(collection);
    }
    return result.data;
  });
  return parsed.toSorted(compare);
}

function assembleFile(
  snapshot: UserDataSnapshot,
  repoRefs: readonly RepoRef[],
  meta: ExportMeta,
): ExportFile {
  const { exportedAt, appVersion } = meta;
  return {
    ...{ format: EXPORT_FORMAT, schemaVersion: EXPORT_SCHEMA_VERSION, exportedAt, appVersion },
    repoRefs: canonical('repoRefs', repoRefSchema, repoRefs, byRefId),
    tags: canonical('tags', tagRecordSchema, snapshot.tags, byId),
    repoTags: canonical('repoTags', repoTagRecordSchema, snapshot.repoTags, byRepoTag),
    notes: canonical('notes', noteRecordSchema, snapshot.notes, byRepoId),
    followUps: canonical('followUps', followUpRecordSchema, snapshot.followUps, byRepoId),
    folders: canonical('folders', folderRecordSchema, snapshot.folders, byId),
    folderItems: canonical('folderItems', folderItemRecordSchema, snapshot.folderItems, byItem),
    links: canonical('links', linkRecordSchema, snapshot.links, byId),
    savedRepos: canonical('savedRepos', savedRepoRecordSchema, snapshot.savedRepos, byRepoId),
    importBatches: canonical(
      'importBatches',
      importBatchRecordSchema,
      snapshot.importBatches,
      byId,
    ),
  };
}

/** The export file of a snapshot; `invalid-data` when a record fails its schema. */
export function buildExportFile(
  snapshot: UserDataSnapshot,
  repoRefs: readonly RepoRef[],
  meta: ExportMeta,
): Result<ExportFile, ExportError> {
  try {
    return ok(assembleFile(snapshot, repoRefs, meta));
  } catch (thrown) {
    if (thrown instanceof InvalidExportData) {
      return err({
        code: 'invalid-data',
        collection: thrown.collection,
        messageKey: 'errors.export.invalidData',
      });
    }
    throw thrown;
  }
}

/** The references of the records' repositories: from `repos`, else from the saved record. */
export async function readRepoRefs(
  db: RepoOrganizerDb,
  snapshot: UserDataSnapshot,
): Promise<readonly RepoRef[]> {
  const ids = referencedRepoIds(snapshot);
  const rows = await db.repos.bulkGet([...ids]);
  const saved = new Map(snapshot.savedRepos.map((record) => [record.repoId, record]));
  return ids.flatMap((id, index) => {
    const source = rows[index] ?? saved.get(id);
    return source === undefined ? [] : [{ id, nodeId: source.nodeId, fullName: source.fullName }];
  });
}

/** Reads the user data and builds the file; run inside a transaction over the user tables. */
export async function readExportFile(
  db: RepoOrganizerDb,
  meta: ExportMeta,
): Promise<Result<ExportFile, ExportError>> {
  const snapshot = await readUserData(db);
  return buildExportFile(snapshot, await readRepoRefs(db, snapshot), meta);
}

/** The export file of everything the user made, read in one transaction. */
export async function exportUserData(
  db: RepoOrganizerDb,
  options: ExportOptions,
): Promise<Result<ExportFile, ExportError>> {
  const clock = options.clock ?? systemClock;
  const meta = { exportedAt: new Date(clock.now()).toISOString(), appVersion: options.appVersion };
  try {
    return await db.transaction('r', [...userDataTables(db), db.repos], () =>
      readExportFile(db, meta),
    );
  } catch {
    (options.logger ?? sharedLogger).warn('The export could not read the database.');
    return err(STORAGE_ERROR);
  }
}

/** The text of the file: indented JSON with a final newline. */
export function serializeExportFile(file: ExportFile): string {
  return `${JSON.stringify(file, null, 2)}\n`;
}

/**
 * Review L4: whether the text of an export is larger than an import reads (MAX_IMPORT_MB): the UI
 * warns that the file is a backup that cannot be imported back as it is (`export.tooLargeForImport`).
 */
export function exceedsImportLimit(text: string): boolean {
  return text.length > MAX_IMPORT_MB * CHARS_PER_MB;
}

/** `repo-organizer-export-YYYY-MM-DD.json`, by the UTC day of the export. */
export function exportFileName(file: ExportFile): string {
  return `repo-organizer-export-${file.exportedAt.slice(0, 10)}.json`;
}
