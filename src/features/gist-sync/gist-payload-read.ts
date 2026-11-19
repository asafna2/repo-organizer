// T8.03 (PRD 3.7, R21; fix round): reading the payload files of the sync gist (written by
// gist-payload.ts). The meta file comes first: another format is not sync data, and a newer version
// is refused whole, never half-read. It must name each part file once. Only the files it names are
// read, each with at most FILE_MAX_RECORDS records, each part with at most its record cap. A part
// file the meta names but the gist lacks is `incomplete`; the sync treats that as a race and, on
// its last try, reads in `partial` mode, where such parts are reported missing instead, so it can
// recover by writing from this device (gist-run.ts). Every record passes its store's schema (a
// `javascript:` link never gets in); one that fails is kept aside as it is (`passthrough`) and
// written back unchanged, never erased. Stamps far in the future are clamped to now (gist-clamp.ts).
import { z } from 'zod';
import { MAX_FILE_RECORDS } from '@/features/export-import/export-file-schema';
import { err, ok, type Result } from '@/shared/result';
import { clampRecord } from './gist-clamp';
import { FILE_MAX_RECORDS, GIST_MAX_FILES, PART_FILE, PAYLOAD_PARTS } from './gist-files';
import {
  GIST_FORMAT,
  GIST_SCHEMA_VERSION,
  META_FILE,
  cappedDevices,
  payloadError,
  type Passthrough,
  type PayloadError,
  type PayloadMeta,
  type PayloadPart,
} from './gist-payload';
import { PART_SCHEMAS, devicesSchema } from './gist-schemas';
import { EMPTY_SYNC_DATA, type SyncData } from './sync-data';

export interface ReadOptions {
  /** Clamps stamps more than a day after this time; none without it. */
  readonly now?: number;
  /** Reports missing or damaged parts instead of failing (the recovery of a raced gist). */
  readonly partial?: boolean;
}

export interface ParsedPayload {
  readonly data: SyncData;
  readonly meta: PayloadMeta;
  /** Records that failed their schema, by part: kept aside, written back unchanged. */
  readonly skipped: Readonly<Partial<Record<PayloadPart, number>>>;
  readonly passthrough: Passthrough;
  /** Records whose far-future stamps were clamped to now. */
  readonly clamped: number;
  /** Parts that could not be read (partial mode only). */
  readonly missing: readonly PayloadPart[];
  /** The texts of each entity's part files, in the meta file's order. */
  readonly texts: Readonly<Record<PayloadPart, readonly string[]>>;
}

const fileNameSchema = z.string().regex(PART_FILE);
const writeIdSchema = z.string().regex(/^[\w-]{1,64}$/u);
const namesSchema = z.array(fileNameSchema).min(1).max(GIST_MAX_FILES);

const metaSchema = z
  .object({
    format: z.literal(GIST_FORMAT),
    schemaVersion: z.literal(GIST_SCHEMA_VERSION),
    writeId: writeIdSchema,
    deviceId: z.string().min(1).max(64),
    writtenAt: z.iso.datetime(),
    appVersion: z.string().min(1).max(64),
    devices: devicesSchema,
    files: z.object(
      Object.fromEntries(PAYLOAD_PARTS.map((part) => [part, namesSchema])) as Record<
        PayloadPart,
        typeof namesSchema
      >,
    ),
  })
  .refine((meta) => {
    const names = Object.values(meta.files).flat();
    return new Set(names).size === names.length && names.length <= GIST_MAX_FILES;
  });

const headerSchema = z.object({ format: z.literal(GIST_FORMAT), schemaVersion: z.number() });

const partSchema = (part: PayloadPart) =>
  z.object({
    format: z.literal(GIST_FORMAT),
    schemaVersion: z.literal(GIST_SCHEMA_VERSION),
    part: z.literal(part),
    records: z.array(z.unknown()).max(FILE_MAX_RECORDS),
  });

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

/** The meta file, or why the gist is not readable sync data. */
export function readMeta(files: ReadonlyMap<string, string>): Result<PayloadMeta, PayloadError> {
  const text = files.get(META_FILE);
  if (text === undefined) {
    return err(payloadError('not-sync-data'));
  }
  const value = parseJson(text);
  const header = headerSchema.safeParse(value);
  if (!header.success) {
    return err(payloadError(value === undefined ? 'malformed' : 'not-sync-data'));
  }
  if (header.data.schemaVersion > GIST_SCHEMA_VERSION) {
    return err(payloadError('future-version'));
  }
  const meta = metaSchema.safeParse(value);
  return meta.success
    ? ok({ ...meta.data, devices: cappedDevices(meta.data.devices) })
    : err(payloadError('malformed'));
}

interface PartRead {
  readonly records: readonly unknown[];
  readonly passthrough: readonly unknown[];
  readonly clamped: number;
  readonly missing: boolean;
  readonly texts: readonly string[];
}

const MISSING: PartRead = { records: [], passthrough: [], clamped: 0, missing: true, texts: [] };

function readEnvelopes(
  part: PayloadPart,
  names: readonly string[],
  files: ReadonlyMap<string, string>,
): Result<{ readonly raw: readonly unknown[]; readonly texts: readonly string[] }, PayloadError> {
  let raw: readonly unknown[] = [];
  let texts: readonly string[] = [];
  for (const name of names) {
    const text = files.get(name);
    if (text === undefined) {
      return err(payloadError('incomplete'));
    }
    const envelope = partSchema(part).safeParse(parseJson(text));
    if (!envelope.success) {
      return err(payloadError('malformed'));
    }
    raw = [...raw, ...envelope.data.records];
    texts = [...texts, text];
  }
  return raw.length > MAX_FILE_RECORDS[part] ? err(payloadError('malformed')) : ok({ raw, texts });
}

function readPart(
  part: PayloadPart,
  names: readonly string[],
  files: ReadonlyMap<string, string>,
  options: ReadOptions,
): Result<PartRead, PayloadError> {
  const envelopes = readEnvelopes(part, names, files);
  if (!envelopes.success) {
    return options.partial === true ? ok(MISSING) : envelopes;
  }
  const schema = PART_SCHEMAS[part];
  const parsed = envelopes.data.raw.map((record) => ({ record, result: schema.safeParse(record) }));
  const valid = parsed.flatMap(({ result }) => (result.success ? [result.data as object] : []));
  const records =
    options.now === undefined ? valid : valid.map((r) => clampRecord(r, options.now ?? 0));
  return ok({
    records,
    passthrough: parsed.flatMap(({ record, result }) => (result.success ? [] : [record])),
    clamped: records.filter((record, index) => record !== valid[index]).length,
    missing: false,
    texts: envelopes.data.texts,
  });
}

function devicesOf(meta: PayloadMeta, now: number | undefined) {
  return now === undefined
    ? meta.devices
    : Object.fromEntries(
        Object.entries(meta.devices).map(([id, seen]) => [id, clampRecord(seen, now)]),
      );
}

/** The sync data of the gist's files, or why they cannot be read. */
export function parsePayload(
  files: ReadonlyMap<string, string>,
  options: ReadOptions = {},
): Result<ParsedPayload, PayloadError> {
  const meta = readMeta(files);
  if (!meta.success) {
    return meta;
  }
  let reads: readonly (readonly [PayloadPart, PartRead])[] = [];
  for (const part of PAYLOAD_PARTS) {
    const read = readPart(part, meta.data.files[part], files, options);
    if (!read.success) {
      return read;
    }
    reads = [...reads, [part, read.data]];
  }
  const pick = <T>(field: (read: PartRead) => T) =>
    Object.fromEntries(reads.map(([part, read]) => [part, field(read)]));
  const skipped = Object.fromEntries(
    reads
      .filter(([, r]) => r.passthrough.length > 0)
      .map(([part, r]) => [part, r.passthrough.length]),
  );
  const data = {
    ...EMPTY_SYNC_DATA,
    ...pick((r) => r.records),
    devices: devicesOf(meta.data, options.now),
  };
  return ok({
    data: data,
    meta: meta.data,
    skipped,
    passthrough: Object.fromEntries(
      reads.filter(([, r]) => r.passthrough.length > 0).map(([part, r]) => [part, r.passthrough]),
    ),
    clamped: reads.reduce((sum, [, r]) => sum + r.clamped, 0),
    missing: reads.filter(([, r]) => r.missing).map(([part]) => part),
    texts: pick((r) => r.texts) as Record<PayloadPart, readonly string[]>,
  });
}
