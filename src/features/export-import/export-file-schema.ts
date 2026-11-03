// The JSON export file (FR-05, PRD 3.3; T3.10, T3.21, T4.09, T5.08). Version 2 is the only
// version this build writes: version 1 was never released and is folded into it, and a v1 file
// imports with empty links, saved repositories and import batches, its folders at the top level.
// A file is checked whole before anything is written, in this order: its size (before
// JSON.parse); its format and version (a future version is refused, never half-read); the number
// of records of each collection (review M5, before any record is read); its top-level fields;
// every link URL (one forbidden scheme or credentials rejects the whole file); every record
// against the schema its store writes with (folders get the tree fields older files lack first,
// and a follow-up must fire at the time its state gives); then duplicate keys, tags on
// repositories whose tag is missing, memberships or folder links whose folder is missing and the
// link rules of each owner (review M2); the folder tree itself; and, for a file from outside,
// stamps more than a day after the import time (review M3, export-file-stamps.ts). Errors name a
// record by collection, position and id only.
import { z } from 'zod';
import { folderItemRecordSchema, folderRecordSchema } from '@/features/folders/folder-schema';
import { followUpRecordSchema } from '@/features/follow-ups/follow-up-schema';
import { linkRecordSchema, normalizeLinkUrl } from '@/features/links/link-schema';
import type { ExportFile, RepoRef } from '@/shared/db/types';
import {
  fullNameSchema,
  importBatchRecordSchema,
  isoDateTimeSchema,
  noteRecordSchema,
  recordIdSchema,
  repoIdSchema,
  repoTagRecordSchema,
  savedRepoRecordSchema,
  tagRecordSchema,
} from '@/shared/db/user-schema';
import { err, ok, type Result } from '@/shared/result';
import { systemClock } from '@/shared/time/clock';
import { findTreeError, withFolderDefaults } from './export-file-folders';
import { findIntegrityError } from './export-file-integrity';
import { findFutureStamp } from './export-file-stamps';
import {
  EXPORT_COLLECTIONS,
  NOT_EXPORT,
  NOT_JSON,
  forbiddenLink,
  futureVersion,
  invalidRecord,
  malformed,
  tooLarge,
  tooMany,
  type ExportCollection,
  type ImportFileError,
} from './import-errors';

export const EXPORT_FORMAT = 'repo-organizer-export';
export const EXPORT_SCHEMA_VERSION = 2;
/** The largest file import reads, in MB of text. */
export const MAX_IMPORT_MB = 32;
export const CHARS_PER_MB = 1024 * 1024;

export interface ParsedExportFile {
  /** The file in version 2, migrated when it was older. */
  readonly file: ExportFile;
  /** The version the file was written in. */
  readonly sourceVersion: 1 | 2;
}

export interface ValidateOptions {
  /**
   * The import time (epoch ms): a stamp more than a day after it refuses the file (review M3).
   * Pass it for every file from outside; a stored backup is checked without it.
   */
  readonly now?: number;
}

export interface ParseOptions {
  /** The size limit; MAX_IMPORT_MB by default. */
  readonly maxMb?: number;
  /** The import time for the stamp check; the system clock by default. */
  readonly now?: number;
}

export const repoRefSchema: z.ZodType<RepoRef> = z
  .object({
    id: repoIdSchema,
    nodeId: z.string().min(1).max(100).nullable(),
    fullName: fullNameSchema,
  })
  .readonly();

/**
 * Review M5: the most records of each collection a file may hold, from the product limits (10,000
 * repositories per design budget, several times over; 50 links per owner; 500 items per owner
 * import). A larger collection is refused as `too-many` before any record is read.
 */
export const MAX_FILE_RECORDS: Readonly<Record<ExportCollection, number>> = {
  repoRefs: 50_000,
  tags: 5000,
  repoTags: 200_000,
  notes: 50_000,
  followUps: 50_000,
  folders: 5000,
  folderItems: 200_000,
  links: 100_000,
  savedRepos: 50_000,
  importBatches: 1000,
};

const records = (collection: ExportCollection) =>
  z.array(z.unknown()).max(MAX_FILE_RECORDS[collection]).readonly();

const v1EnvelopeSchema = z.object({
  format: z.literal(EXPORT_FORMAT),
  schemaVersion: z.literal(1),
  exportedAt: isoDateTimeSchema,
  appVersion: z.string().min(1).max(64),
  repoRefs: records('repoRefs'),
  tags: records('tags'),
  repoTags: records('repoTags'),
  notes: records('notes'),
  followUps: records('followUps'),
  folders: records('folders'),
  folderItems: records('folderItems'),
});

const v2EnvelopeSchema = v1EnvelopeSchema.extend({
  schemaVersion: z.literal(2),
  links: records('links'),
  savedRepos: records('savedRepos'),
  importBatches: records('importBatches'),
});

type Envelope = z.output<typeof v2EnvelopeSchema>;

const headerSchema = z.object({ format: z.literal(EXPORT_FORMAT), schemaVersion: z.unknown() });
const versionSchema = z.number().int().positive();
const rawKeysSchema = z.record(z.string(), z.unknown());

/** The field paths of failed checks, each once; values are left out (they may be private). */
function fieldPaths(error: z.ZodError): readonly string[] {
  const paths = error.issues.map((issue) =>
    issue.path.length === 0 ? '(root)' : issue.path.map(String).join('.'),
  );
  return [...new Set(paths)];
}

function plainId(value: unknown): string | null {
  if (typeof value === 'number') {
    return Number.isSafeInteger(value) && value > 0 ? String(value) : null;
  }
  const parsed = recordIdSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** The id that names a raw record in an error, when it is a plain id; never other content. */
export function recordIdOf(collection: ExportCollection, raw: unknown): string | null {
  const parsed = rawKeysSchema.safeParse(raw);
  const keys: Readonly<Record<string, unknown>> = parsed.success ? parsed.data : {};
  if (collection === 'repoTags') {
    const repoId = plainId(keys.repoId);
    const tagId = plainId(keys.tagId);
    return repoId === null || tagId === null ? null : `${repoId}:${tagId}`;
  }
  if (collection === 'folderItems') {
    const folderId = plainId(keys.folderId);
    const repoId = plainId(keys.repoId);
    return folderId === null || repoId === null ? null : `${folderId}:${repoId}`;
  }
  const byRepo = ['notes', 'followUps', 'savedRepos'].includes(collection);
  return plainId(byRepo ? keys.repoId : keys.id);
}

/** The first record of a collection that failed its schema; thrown to end the pass early. */
class RecordFailure extends Error {
  constructor(
    readonly index: number,
    readonly issues: z.ZodError,
  ) {
    super('A record of the file failed its schema.');
  }
}

/**
 * Every record parsed with `schema`, in one pass that stops at the first failure (review M5): a
 * hostile file of millions of bad records costs one failed check, not one ZodError each.
 */
function parseRecords<T>(
  collection: ExportCollection,
  schema: z.ZodType<T>,
  items: readonly unknown[],
): Result<readonly T[], ImportFileError> {
  try {
    return ok(
      items.map((item, index) => {
        const result = schema.safeParse(item);
        if (!result.success) {
          throw new RecordFailure(index, result.error);
        }
        return result.data;
      }),
    );
  } catch (thrown) {
    if (!(thrown instanceof RecordFailure)) {
      throw thrown;
    }
    const record = {
      collection,
      index: thrown.index,
      id: recordIdOf(collection, items[thrown.index]),
    };
    return err(invalidRecord(record, fieldPaths(thrown.issues)));
  }
}

/** The first collection with more records than MAX_FILE_RECORDS allows, as an error; else null. */
function findTooMany(value: unknown): ImportFileError | null {
  const parsed = rawKeysSchema.safeParse(value);
  const raw: Readonly<Record<string, unknown>> = parsed.success ? parsed.data : {};
  const found = EXPORT_COLLECTIONS.find((collection) => {
    const items = raw[collection];
    return Array.isArray(items) && items.length > MAX_FILE_RECORDS[collection];
  });
  return found === undefined ? null : tooMany(found, MAX_FILE_RECORDS[found]);
}

/** The first link whose URL has a forbidden scheme or credentials, as an error; else null. */
function findForbiddenLink(links: readonly unknown[]): ImportFileError | null {
  for (const [index, raw] of links.entries()) {
    const parsed = rawKeysSchema.safeParse(raw);
    const url = parsed.success ? parsed.data.url : undefined;
    const normalized = typeof url === 'string' ? normalizeLinkUrl(url) : null;
    if (normalized?.success === false && ['scheme', 'credentials'].includes(normalized.error)) {
      const record = { collection: 'links' as const, index, id: recordIdOf('links', raw) };
      return forbiddenLink(record, normalized.error);
    }
  }
  return null;
}

type FileParts<K extends keyof ExportFile> = Result<Pick<ExportFile, K>, ImportFileError>;

type TaggedKeys = 'repoRefs' | 'tags' | 'repoTags' | 'notes' | 'followUps';

function parseTagged(envelope: Envelope): FileParts<TaggedKeys> {
  const repoRefs = parseRecords('repoRefs', repoRefSchema, envelope.repoRefs);
  if (!repoRefs.success) {
    return repoRefs;
  }
  const tags = parseRecords('tags', tagRecordSchema, envelope.tags);
  if (!tags.success) {
    return tags;
  }
  const repoTags = parseRecords('repoTags', repoTagRecordSchema, envelope.repoTags);
  if (!repoTags.success) {
    return repoTags;
  }
  const notes = parseRecords('notes', noteRecordSchema, envelope.notes);
  if (!notes.success) {
    return notes;
  }
  const followUps = parseRecords('followUps', followUpRecordSchema, envelope.followUps);
  return followUps.success
    ? ok({
        ...{ repoRefs: repoRefs.data, tags: tags.data, repoTags: repoTags.data },
        ...{ notes: notes.data, followUps: followUps.data },
      })
    : followUps;
}

function parseFolders(envelope: Envelope): FileParts<'folders' | 'folderItems'> {
  const folders = parseRecords('folders', folderRecordSchema, withFolderDefaults(envelope.folders));
  if (!folders.success) {
    return folders;
  }
  const items = parseRecords('folderItems', folderItemRecordSchema, envelope.folderItems);
  return items.success ? ok({ folders: folders.data, folderItems: items.data }) : items;
}

function parseLinked(envelope: Envelope): FileParts<'links' | 'savedRepos' | 'importBatches'> {
  const links = parseRecords('links', linkRecordSchema, envelope.links);
  if (!links.success) {
    return links;
  }
  const savedRepos = parseRecords('savedRepos', savedRepoRecordSchema, envelope.savedRepos);
  if (!savedRepos.success) {
    return savedRepos;
  }
  const batches = parseRecords('importBatches', importBatchRecordSchema, envelope.importBatches);
  return batches.success
    ? ok({ links: links.data, savedRepos: savedRepos.data, importBatches: batches.data })
    : batches;
}

/** Every record parsed with its store's schema; the first one that fails is the error. */
function parseCollections(envelope: Envelope): Result<ExportFile, ImportFileError> {
  const tagged = parseTagged(envelope);
  if (!tagged.success) {
    return tagged;
  }
  const folders = parseFolders(envelope);
  if (!folders.success) {
    return folders;
  }
  const linked = parseLinked(envelope);
  if (!linked.success) {
    return linked;
  }
  const { format, exportedAt, appVersion } = envelope;
  return ok({
    ...{ format, schemaVersion: EXPORT_SCHEMA_VERSION, exportedAt, appVersion },
    ...tagged.data,
    ...folders.data,
    ...linked.data,
  });
}

/** The top-level fields of version `version`, as version 2 (v1 gets the three empty arrays). */
function readEnvelope(value: unknown, version: 1 | 2): Result<Envelope, ImportFileError> {
  if (version === 1) {
    const v1 = v1EnvelopeSchema.safeParse(value);
    return v1.success
      ? ok({ ...v1.data, schemaVersion: 2, links: [], savedRepos: [], importBatches: [] })
      : err(malformed(fieldPaths(v1.error)));
  }
  const v2 = v2EnvelopeSchema.safeParse(value);
  return v2.success ? ok(v2.data) : err(malformed(fieldPaths(v2.error)));
}

function readVersion(value: unknown): Result<1 | 2, ImportFileError> {
  const header = headerSchema.safeParse(value);
  if (!header.success) {
    return err(NOT_EXPORT);
  }
  const version = versionSchema.safeParse(header.data.schemaVersion);
  if (!version.success) {
    return err(malformed(['schemaVersion']));
  }
  if (version.data > EXPORT_SCHEMA_VERSION) {
    return err(futureVersion(version.data));
  }
  return ok(version.data === 1 ? 1 : 2);
}

/** Checks a parsed JSON value as an export file (also a stored backup); migrates v1 to v2. */
export function validateExportFile(
  value: unknown,
  options: ValidateOptions = {},
): Result<ParsedExportFile, ImportFileError> {
  const version = readVersion(value);
  if (!version.success) {
    return version;
  }
  const crowded = findTooMany(value);
  if (crowded !== null) {
    return err(crowded);
  }
  const envelope = readEnvelope(value, version.data);
  if (!envelope.success) {
    return envelope;
  }
  const refusal = findForbiddenLink(envelope.data.links);
  if (refusal !== null) {
    return err(refusal);
  }
  const file = parseCollections(envelope.data);
  if (!file.success) {
    return file;
  }
  const refused =
    findIntegrityError(file.data) ??
    findTreeError(file.data) ??
    (options.now === undefined ? null : findFutureStamp(file.data, options.now));
  return refused === null ? ok({ file: file.data, sourceVersion: version.data }) : err(refused);
}

/**
 * Review L4: the size check of a picked file by `File.size` (bytes), which the UI must run before
 * `file.text()`, so that a huge file is never read into memory. A UTF-8 file has at least as many
 * bytes as characters, so this check is never looser than the one on the text.
 */
export function importFileSizeError(bytes: number, maxMb = MAX_IMPORT_MB): ImportFileError | null {
  return bytes > maxMb * CHARS_PER_MB ? tooLarge(maxMb) : null;
}

/**
 * Reads the text of an import file: the size first, then JSON, then the export file checks. The
 * UI checks the picked file with importFileSizeError before it reads the text.
 */
export function parseExportFile(
  text: string,
  options: ParseOptions = {},
): Result<ParsedExportFile, ImportFileError> {
  const maxMb = options.maxMb ?? MAX_IMPORT_MB;
  if (text.length > maxMb * CHARS_PER_MB) {
    return err(tooLarge(maxMb));
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return err(NOT_JSON);
  }
  return validateExportFile(value, { now: options.now ?? systemClock.now() });
}
