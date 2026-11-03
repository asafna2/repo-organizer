// Stamps from the future (review M3). A file whose records carry a time far after the import
// would poison last-write-wins: such a record wins every merge, and the stamper would have to
// stamp the next edit after it (PRD 3.7). Import refuses a file with any `updatedAt`, `deletedAt`,
// `createdAt`, `savedAt`, `undoneAt` or `exportedAt` more than MAX_STAMP_SKEW_MS (a day, the
// clock skew another device may have) after the import time. Stored backups are checked without
// this limit: they hold what this device already had. A record is named by its id only. The due,
// snooze and fire times of a follow-up (P5) are not stamps: they may lie far ahead.
import type { ExportFile } from '@/shared/db/types';
import { MAX_STAMP_SKEW_MS } from '@/shared/sync-meta/stamp';
import { itemKey } from './export-file-integrity';
import { futureStamp, type ExportCollection, type ImportFileError } from './import-errors';

const STAMP_FIELDS: ReadonlySet<string> = new Set([
  'updatedAt',
  'deletedAt',
  'createdAt',
  'savedAt',
  'undoneAt',
]);

const byId = (record: { readonly id: string }) => record.id;
const byRepo = (record: { readonly repoId: number }) => String(record.repoId);
const byRepoTag = (record: { readonly repoId: number; readonly tagId: string }) =>
  `${String(record.repoId)}:${record.tagId}`;

function isLate(record: object, limit: number): boolean {
  return Object.entries(record as Readonly<Record<string, unknown>>).some(
    ([field, value]) =>
      STAMP_FIELDS.has(field) && typeof value === 'string' && Date.parse(value) > limit,
  );
}

function firstLate<T extends object>(
  collection: ExportCollection,
  records: readonly T[],
  idOf: (record: T) => string,
  limit: number,
): ImportFileError | null {
  const index = records.findIndex((record) => isLate(record, limit));
  const record = records[index];
  return record === undefined ? null : futureStamp({ collection, index, id: idOf(record) });
}

/** The export date or the first record more than a day after `now`, as an error; else null. */
export function findFutureStamp(file: ExportFile, now: number): ImportFileError | null {
  const limit = now + MAX_STAMP_SKEW_MS;
  if (Date.parse(file.exportedAt) > limit) {
    return futureStamp(null);
  }
  return (
    firstLate('tags', file.tags, byId, limit) ??
    firstLate('repoTags', file.repoTags, byRepoTag, limit) ??
    firstLate('notes', file.notes, byRepo, limit) ??
    firstLate('followUps', file.followUps, byRepo, limit) ??
    firstLate('folders', file.folders, byId, limit) ??
    firstLate('folderItems', file.folderItems, itemKey, limit) ??
    firstLate('links', file.links, byId, limit) ??
    firstLate('savedRepos', file.savedRepos, byRepo, limit) ??
    firstLate('importBatches', file.importBatches, byId, limit)
  );
}
