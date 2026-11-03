// The JSON export file (FR-05, PRD 3.3; T3.10, T3.21, T4.09, T5.08). Version 2 is the only version this
// build writes: version 1 was never released and is folded into it, and a v1 file imports with
// empty links, saved repositories and import batches, its folders at the top level. A file is
// checked whole before anything is written, in this order: its size (before JSON.parse); its
// format and version (a future version is refused, never half-read); its top-level fields;
// every link URL (one forbidden scheme or
// credentials rejects the whole file); every record against the schema its store writes with
// (folders get the tree fields older files lack first); then duplicate keys, tags on
// repositories whose tag is missing and memberships or folder links whose folder is missing; and
// last the folder tree itself. Errors name a record by collection, position and id only.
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
import { findTreeError, withFolderDefaults } from './export-file-folders';
import { findIntegrityError } from './export-file-integrity';
import {
  NOT_EXPORT,
  NOT_JSON,
  forbiddenLink,
  futureVersion,
  invalidRecord,
  malformed,
  tooLarge,
  type ExportCollection,
  type ImportFileError,
} from './import-errors';

export const EXPORT_FORMAT = 'repo-organizer-export';
export const EXPORT_SCHEMA_VERSION = 2;
/** The largest file import reads, in MB of text. */
export const MAX_IMPORT_MB = 32;
const CHARS_PER_MB = 1024 * 1024;

export interface ParsedExportFile {
  /** The file in version 2, migrated when it was older. */
  readonly file: ExportFile;
  /** The version the file was written in. */
  readonly sourceVersion: 1 | 2;
}

export interface ParseOptions {
  /** The size limit; MAX_IMPORT_MB by default. */
  readonly maxMb?: number;
}

export const repoRefSchema: z.ZodType<RepoRef> = z
  .object({
    id: repoIdSchema,
    nodeId: z.string().min(1).max(100).nullable(),
    fullName: fullNameSchema,
  })
  .readonly();

const records = z.array(z.unknown()).readonly();

const v1EnvelopeSchema = z.object({
  format: z.literal(EXPORT_FORMAT),
  schemaVersion: z.literal(1),
  exportedAt: isoDateTimeSchema,
  appVersion: z.string().min(1).max(64),
  repoRefs: records,
  tags: records,
  repoTags: records,
  notes: records,
  followUps: records,
  folders: records,
  folderItems: records,
});

const v2EnvelopeSchema = v1EnvelopeSchema.extend({
  schemaVersion: z.literal(2),
  links: records,
  savedRepos: records,
  importBatches: records,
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

function parseRecords<T>(
  collection: ExportCollection,
  schema: z.ZodType<T>,
  items: readonly unknown[],
): Result<readonly T[], ImportFileError> {
  const results = items.map((item) => schema.safeParse(item));
  const failedAt = results.findIndex((result) => !result.success);
  const failed = results[failedAt];
  if (failed !== undefined && !failed.success) {
    const record = { collection, index: failedAt, id: recordIdOf(collection, items[failedAt]) };
    return err(invalidRecord(record, fieldPaths(failed.error)));
  }
  return ok(results.flatMap((result) => (result.success ? [result.data] : [])));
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
export function validateExportFile(value: unknown): Result<ParsedExportFile, ImportFileError> {
  const version = readVersion(value);
  if (!version.success) {
    return version;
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
  const refused = findIntegrityError(file.data) ?? findTreeError(file.data);
  return refused === null ? ok({ file: file.data, sourceVersion: version.data }) : err(refused);
}

/** Reads the text of an import file: the size first, then JSON, then the export file checks. */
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
  return validateExportFile(value);
}
