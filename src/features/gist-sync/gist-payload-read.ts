// T8.03 (PRD 3.7, R21; fix rounds): reading the payload files of the sync gist (written by
// gist-payload.ts). The meta file comes first: another format is not sync data, and a newer version
// is refused whole, never half-read. It must name each part file once. Only the files it names are
// read, each with at most FILE_MAX_RECORDS records, each part with at most its record cap. A part
// file the meta names but the gist lacks is `incomplete`: a damaged gist (every push is one PATCH
// that carries the meta with all its parts, so no race leaves one), and the sync stops on it,
// writing nothing. Every record passes its store's schema (a `javascript:` link never gets in); one
// that fails is kept aside as it is (`passthrough`) and written back unchanged, never erased.
// Stamps far in the future, records' and devices' marks alike, are clamped to now (gist-clamp.ts).
import { z } from 'zod';
import { MAX_FILE_RECORDS } from '@/features/export-import/export-file-schema';
import type { VersionStamp } from '@/shared/db/gist-types';
import type { Link, Note } from '@/shared/db/types';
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
import { PART_SCHEMAS, devicesSchema, type GistNote, type LinkMarker } from './gist-schemas';
import type { NoteVectors } from './note-vectors';
import { EMPTY_SYNC_DATA, type DeviceSeen, type SyncData } from './sync-data';

export interface ReadOptions {
  /** Clamps stamps more than a day after this time; none without it. */
  readonly now?: number;
}

export interface ParsedPayload {
  readonly data: SyncData;
  readonly meta: PayloadMeta;
  /** Records that failed their schema, by part: kept aside, written back unchanged. */
  readonly skipped: Readonly<Partial<Record<PayloadPart, number>>>;
  readonly passthrough: Passthrough;
  /** Records whose far-future stamps were clamped to now. */
  readonly clamped: number;
  /** The texts of each entity's part files, in the meta file's order. */
  readonly texts: Readonly<Record<PayloadPart, readonly string[]>>;
  /** Each note's version vector, by repository (the notes of `data` carry none). */
  readonly vectors: NoteVectors;
  /** Each note's stamp as written, before clamping: the tie-break of note-vectors.ts. */
  readonly rawNoteStamps: ReadonlyMap<number, VersionStamp>;
  /** Link markers of the gist (R3-8): held aside, never merged or stored, written back. */
  readonly linkMarkers: readonly LinkMarker[];
}

const isMarker = (link: Link | LinkMarker): link is LinkMarker => 'privateMarker' in link;

/** The notes without their vectors, the vectors, and the stamps as written (R3-3, R3-5). */
function splitNotes(records: readonly unknown[], unclamped: readonly unknown[]) {
  const wire = records as readonly GistNote[];
  const raw = unclamped as readonly GistNote[];
  return {
    notes: wire.map((note): Note => ({
      repoId: note.repoId,
      body: note.body,
      updatedAt: note.updatedAt,
      deletedAt: note.deletedAt,
      deviceId: note.deviceId,
    })),
    vectors: new Map(wire.map((note) => [note.repoId, note.vv])) as NoteVectors,
    raw: new Map(
      raw.map((note) => [note.repoId, { updatedAt: note.updatedAt, deviceId: note.deviceId }]),
    ) as ReadonlyMap<number, VersionStamp>,
  };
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

/** The meta file, or why the gist is not readable sync data. Devices come unclamped and uncapped. */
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
  return meta.success ? ok(meta.data) : err(payloadError('malformed'));
}

interface PartRead {
  readonly records: readonly unknown[];
  /** The valid records before clamping. */
  readonly unclamped: readonly unknown[];
  readonly passthrough: readonly unknown[];
  readonly clamped: number;
  readonly texts: readonly string[];
}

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
    return envelopes;
  }
  const schema = PART_SCHEMAS[part];
  const parsed = envelopes.data.raw.map((record) => ({ record, result: schema.safeParse(record) }));
  const valid = parsed.flatMap(({ result }) => (result.success ? [result.data as object] : []));
  const records =
    options.now === undefined ? valid : valid.map((r) => clampRecord(r, options.now ?? 0));
  return ok({
    records,
    unclamped: valid,
    passthrough: parsed.flatMap(({ record, result }) => (result.success ? [] : [record])),
    clamped: records.filter((record, index) => record !== valid[index]).length,
    texts: envelopes.data.texts,
  });
}

/** Re-review N7: the marks clamped first, then the map capped to the newest. */
function devicesOf(
  devices: Readonly<Record<string, DeviceSeen>>,
  now: number | undefined,
): Readonly<Record<string, DeviceSeen>> {
  const clamped =
    now === undefined
      ? devices
      : Object.fromEntries(
          Object.entries(devices).map(([id, seen]) => [id, clampRecord(seen, now)]),
        );
  return cappedDevices(clamped);
}

/** The sync data of the gist's files, or why they cannot be read. */
export function parsePayload(
  files: ReadonlyMap<string, string>,
  options: ReadOptions = {},
): Result<ParsedPayload, PayloadError> {
  const read = readMeta(files);
  if (!read.success) {
    return read;
  }
  const meta = { ...read.data, devices: devicesOf(read.data.devices, options.now) };
  let reads: readonly (readonly [PayloadPart, PartRead])[] = [];
  for (const part of PAYLOAD_PARTS) {
    const one = readPart(part, meta.files[part], files, options);
    if (!one.success) {
      return one;
    }
    reads = [...reads, [part, one.data]];
  }
  const pick = <T>(field: (part: PartRead) => T) =>
    Object.fromEntries(reads.map(([part, value]) => [part, field(value)]));
  const aside = reads.filter(([, r]) => r.passthrough.length > 0);
  const noteRead = reads.find(([part]) => part === 'notes')?.[1];
  const notes = splitNotes(noteRead?.records ?? [], noteRead?.unclamped ?? []);
  const allLinks = (reads.find(([part]) => part === 'links')?.[1].records ?? []) as readonly (
    Link | LinkMarker
  )[];
  return ok({
    data: {
      ...EMPTY_SYNC_DATA,
      ...pick((r) => r.records),
      notes: notes.notes,
      links: allLinks.filter((link): link is Link => !isMarker(link)),
      devices: meta.devices,
    },
    vectors: notes.vectors,
    rawNoteStamps: notes.raw,
    linkMarkers: allLinks.filter(isMarker),
    meta,
    skipped: Object.fromEntries(aside.map(([part, r]) => [part, r.passthrough.length])),
    passthrough: Object.fromEntries(aside.map(([part, r]) => [part, r.passthrough])),
    clamped: reads.reduce((sum, [, r]) => sum + r.clamped, 0),
    texts: pick((r) => r.texts) as Record<PayloadPart, readonly string[]>,
  });
}
