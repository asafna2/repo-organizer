// T8.03 (PRD 3.7, Gate G7 conservative branch, R12, R21): the payload files of the sync gist. A
// meta file, `repo-organizer.meta.json`, carries the format and version, who wrote it and when
// (`writeId` lets the writer find its own write when it reads the gist back), the devices map and
// the names of every part; each entity has its own files (gist-files.ts). Writing passes every
// record through its schema (gist-schemas.ts), so no field outside them goes out, and refuses a
// payload over the size guard. Reading checks the meta file first: another format is not sync
// data, and a newer version is refused whole, never half-read. Every part the meta file names
// must be there. A record that fails its schema is skipped and counted (a `javascript:` link
// never gets in), and fields outside the schema are dropped.
import { z } from 'zod';
import { MAX_FILE_RECORDS } from '@/features/export-import/export-file-schema';
import type { MessageKey } from '@/shared/i18n/en';
import { err, ok, type Result } from '@/shared/result';
import {
  GIST_MAX_FILES,
  GIST_PAYLOAD_MAX_BYTES,
  GIST_PAYLOAD_WARN_BYTES,
  PAYLOAD_PARTS,
  chunkRecords,
  partFileName,
  utf8Bytes,
} from './gist-files';
import { PART_SCHEMAS, devicesSchema } from './gist-schemas';
import { EMPTY_SYNC_DATA, type DeviceSeen, type SyncCollection, type SyncData } from './sync-data';

export const GIST_FORMAT = 'repo-organizer-gist';
export const GIST_SCHEMA_VERSION = 1;
export const META_FILE = 'repo-organizer.meta.json';

export type PayloadPart = SyncCollection | 'repoRefs';

export interface PayloadHeader {
  readonly writeId: string;
  readonly deviceId: string;
  readonly writtenAt: string;
  readonly appVersion: string;
}

export interface PayloadMeta extends PayloadHeader {
  readonly devices: Readonly<Record<string, DeviceSeen>>;
  readonly files: Readonly<Record<PayloadPart, readonly string[]>>;
}

export interface PayloadFiles {
  readonly files: Readonly<Record<string, string>>;
  readonly bytes: number;
  /** The payload passed 80% of the size the sync allows. */
  readonly nearLimit: boolean;
}

export type PayloadErrorCode =
  'not-sync-data' | 'future-version' | 'malformed' | 'incomplete' | 'too-large' | 'invalid-data';

export interface PayloadError {
  readonly code: PayloadErrorCode;
  readonly messageKey: MessageKey;
}

export interface ParsedPayload {
  readonly data: SyncData;
  readonly meta: PayloadMeta;
  /** Records that failed their schema and were skipped, by collection. */
  readonly skipped: Readonly<Partial<Record<PayloadPart, number>>>;
}

const ERROR_KEYS: Readonly<Record<PayloadErrorCode, MessageKey>> = {
  'not-sync-data': 'errors.gist.notSyncData',
  'future-version': 'errors.gist.futureVersion',
  malformed: 'errors.gist.malformed',
  incomplete: 'errors.gist.incomplete',
  'too-large': 'errors.gist.tooLarge',
  'invalid-data': 'errors.gist.invalidData',
};

export function payloadError(code: PayloadErrorCode): PayloadError {
  return { code, messageKey: ERROR_KEYS[code] };
}

const fileNameSchema = z.string().regex(/^repo-organizer\.[a-z-]+(?:\.\d{1,3})?\.json$/u);
const writeIdSchema = z.string().regex(/^[\w-]{1,64}$/u);

const metaSchema = z.object({
  format: z.literal(GIST_FORMAT),
  schemaVersion: z.literal(GIST_SCHEMA_VERSION),
  writeId: writeIdSchema,
  deviceId: z.string().min(1).max(64),
  writtenAt: z.iso.datetime(),
  appVersion: z.string().min(1).max(64),
  devices: devicesSchema,
  files: z.object(
    Object.fromEntries(
      PAYLOAD_PARTS.map((part) => [part, z.array(fileNameSchema).min(1).max(GIST_MAX_FILES)]),
    ) as Record<PayloadPart, z.ZodArray<typeof fileNameSchema>>,
  ),
});

const headerSchema = z.object({ format: z.literal(GIST_FORMAT), schemaVersion: z.number() });

const partSchema = (part: PayloadPart) =>
  z.object({
    format: z.literal(GIST_FORMAT),
    schemaVersion: z.literal(GIST_SCHEMA_VERSION),
    part: z.literal(part),
    records: z.array(z.unknown()).max(MAX_FILE_RECORDS[part]),
  });

class InvalidRecord extends Error {}

function validated(part: PayloadPart, records: readonly unknown[]): readonly unknown[] {
  const schema = PART_SCHEMAS[part];
  return records.map((record) => {
    const parsed = schema.safeParse(record);
    if (!parsed.success) {
      throw new InvalidRecord('A record of this device failed its schema.');
    }
    return parsed.data;
  });
}

function partFiles(part: PayloadPart, records: readonly unknown[]): readonly [string, string][] {
  return chunkRecords(validated(part, records)).map((run, index) => [
    partFileName(part, index),
    JSON.stringify({
      format: GIST_FORMAT,
      schemaVersion: GIST_SCHEMA_VERSION,
      part,
      records: run,
    }),
  ]);
}

/** The files of the payload, or the reason it cannot be written. */
export function buildPayload(
  data: SyncData,
  header: PayloadHeader,
): Result<PayloadFiles, PayloadError> {
  let parts: readonly (readonly [PayloadPart, readonly [string, string][]])[];
  try {
    parts = PAYLOAD_PARTS.map((part) => [part, partFiles(part, data[part])] as const);
  } catch (thrown) {
    if (thrown instanceof InvalidRecord) {
      return err(payloadError('invalid-data'));
    }
    throw thrown;
  }
  const files = Object.fromEntries(parts.map(([part, named]) => [part, named.map(([n]) => n)]));
  const metaText = JSON.stringify({
    format: GIST_FORMAT,
    schemaVersion: GIST_SCHEMA_VERSION,
    ...header,
    devices: devicesSchema.parse(data.devices),
    files,
  });
  const all: readonly [string, string][] = [
    [META_FILE, metaText],
    ...parts.flatMap(([, named]) => named),
  ];
  const bytes = all.reduce((sum, [, text]) => sum + utf8Bytes(text), 0);
  if (bytes > GIST_PAYLOAD_MAX_BYTES || all.length > GIST_MAX_FILES) {
    return err(payloadError('too-large'));
  }
  return ok({ files: Object.fromEntries(all), bytes, nearLimit: bytes > GIST_PAYLOAD_WARN_BYTES });
}

function parseJson(text: string): Result<unknown, PayloadError> {
  try {
    return ok(JSON.parse(text) as unknown);
  } catch {
    return err(payloadError('malformed'));
  }
}

function readMeta(files: ReadonlyMap<string, string>): Result<PayloadMeta, PayloadError> {
  const text = files.get(META_FILE);
  if (text === undefined) {
    return err(payloadError('not-sync-data'));
  }
  const value = parseJson(text);
  if (!value.success) {
    return value;
  }
  const header = headerSchema.safeParse(value.data);
  if (!header.success) {
    return err(payloadError('not-sync-data'));
  }
  if (header.data.schemaVersion > GIST_SCHEMA_VERSION) {
    return err(payloadError('future-version'));
  }
  const meta = metaSchema.safeParse(value.data);
  return meta.success ? ok(meta.data) : err(payloadError('malformed'));
}

interface PartRead {
  readonly records: readonly unknown[];
  readonly skipped: number;
}

function readPart(
  part: PayloadPart,
  names: readonly string[],
  files: ReadonlyMap<string, string>,
): Result<PartRead, PayloadError> {
  let raw: readonly (readonly unknown[])[] = [];
  for (const name of names) {
    const text = files.get(name);
    if (text === undefined) {
      return err(payloadError('incomplete'));
    }
    const value = parseJson(text);
    const envelope = value.success ? partSchema(part).safeParse(value.data) : null;
    if (envelope === null || !envelope.success) {
      return err(payloadError('malformed'));
    }
    raw = [...raw, envelope.data.records];
  }
  const schema = PART_SCHEMAS[part];
  const parsed = raw.flat().map((record) => schema.safeParse(record));
  const records = parsed.flatMap((result) => (result.success ? [result.data] : []));
  return ok({ records, skipped: parsed.length - records.length });
}

/** The sync data of the gist's files, or why they cannot be read. */
export function parsePayload(
  files: ReadonlyMap<string, string>,
): Result<ParsedPayload, PayloadError> {
  const meta = readMeta(files);
  if (!meta.success) {
    return meta;
  }
  let reads: readonly (readonly [PayloadPart, PartRead])[] = [];
  for (const part of PAYLOAD_PARTS) {
    const read = readPart(part, meta.data.files[part], files);
    if (!read.success) {
      return read;
    }
    reads = [...reads, [part, read.data]];
  }
  const data = Object.fromEntries(reads.map(([part, read]) => [part, read.records]));
  const skipped = Object.fromEntries(
    reads.filter(([, read]) => read.skipped > 0).map(([part, read]) => [part, read.skipped]),
  );
  return ok({
    data: { ...EMPTY_SYNC_DATA, ...data, devices: meta.data.devices },
    meta: meta.data,
    skipped,
  });
}
