// T8.03 (PRD 3.7, Gate G7 conservative branch, R12, R21): the payload files of the sync gist, and
// how they are written (gist-payload-read.ts reads them). A meta file, `repo-organizer.meta.json`,
// carries the format and version, who wrote it and when (`writeId`: a write tells another apart
// even within one second), the devices map and the names of every part; the parts carry the
// records under stable names (gist-files.ts). Writing passes every record of this device
// through its store's schema (gist-schemas.ts), so no field outside them goes out. Records of the
// gist that this build cannot read (a newer writer, a damaged record) were kept as they are on
// reading and are written back as they are (`passthrough`, code review H4): a full rewrite never
// erases what another build wrote. Fields are only ever added with a new GIST_SCHEMA_VERSION, so
// an older build refuses a newer gist instead of dropping its fields. The size guard refuses a
// payload over its limits (gist-files.ts) and never throws.
import { MAX_FILE_RECORDS } from '@/features/export-import/export-file-schema';
import type { MessageKey } from '@/shared/i18n/en';
import { err, ok, type Result } from '@/shared/result';
import {
  GIST_FILE_MAX_BYTES,
  GIST_MAX_FILES,
  GIST_PATCH_MAX_BYTES,
  GIST_PATCH_WARN_BYTES,
  PAYLOAD_PARTS,
  chunkRecords,
  partFileName,
  utf8Bytes,
} from './gist-files';
import { withLocalPrivacy, type PrivacyFacts } from './gist-privacy';
import { PART_SCHEMAS, MAX_DEVICES, deviceSeenSchema } from './gist-schemas';
import type { NoteVectors } from './note-vectors';
import type { DeviceSeen, SyncCollection, SyncData } from './sync-data';

export const GIST_FORMAT = 'repo-organizer-gist';
/** Raise it whenever a record gains a field: an older build then refuses instead of dropping it. */
export const GIST_SCHEMA_VERSION = 3;
export const META_FILE = 'repo-organizer.meta.json';

export type PayloadPart = SyncCollection | 'repoRefs';

/** Records of the gist this build could not read, by part, written back unchanged. */
export type Passthrough = Readonly<Partial<Record<PayloadPart, readonly unknown[]>>>;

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
  /** The meta file and every part, by name. */
  readonly files: Readonly<Record<string, string>>;
  readonly meta: string;
  /** The part files only, by name. */
  readonly parts: Readonly<Record<string, string>>;
  /** The texts of each entity's parts in order: equal texts mean equal data, whatever the names. */
  readonly texts: Readonly<Record<PayloadPart, readonly string[]>>;
  readonly bytes: number;
  /** The payload passed 80% of the size the sync allows. */
  readonly nearLimit: boolean;
}

export type PayloadErrorCode =
  | 'not-sync-data'
  | 'future-version'
  | 'malformed'
  | 'incomplete'
  | 'too-large'
  | 'invalid-data'
  | 'file-cut';

export interface PayloadError {
  readonly code: PayloadErrorCode;
  readonly messageKey: MessageKey;
}

const ERROR_KEYS: Readonly<Record<PayloadErrorCode, MessageKey>> = {
  'not-sync-data': 'errors.gist.notSyncData',
  'future-version': 'errors.gist.futureVersion',
  malformed: 'errors.gist.malformed',
  incomplete: 'errors.gist.incomplete',
  'too-large': 'errors.gist.tooLarge',
  'invalid-data': 'errors.gist.invalidData',
  'file-cut': 'errors.gist.fileCut',
};

export function payloadError(code: PayloadErrorCode): PayloadError {
  return { code, messageKey: ERROR_KEYS[code] };
}

class PayloadRefusal extends Error {
  constructor(readonly code: PayloadErrorCode) {
    super('The payload cannot be written.');
  }
}

function validated(part: PayloadPart, records: readonly unknown[]): readonly unknown[] {
  const schema = PART_SCHEMAS[part];
  return records.map((record) => {
    const parsed = schema.safeParse(record);
    if (!parsed.success) {
      throw new PayloadRefusal('invalid-data');
    }
    return parsed.data;
  });
}

function partTexts(part: PayloadPart, records: readonly unknown[]): readonly string[] {
  if (records.length > MAX_FILE_RECORDS[part]) {
    throw new PayloadRefusal('too-large');
  }
  return chunkRecords(records).map((run) => {
    const text = JSON.stringify({
      format: GIST_FORMAT,
      schemaVersion: GIST_SCHEMA_VERSION,
      part,
      records: run,
    });
    if (utf8Bytes(text) > GIST_FILE_MAX_BYTES) {
      throw new PayloadRefusal('too-large');
    }
    return text;
  });
}

/**
 * The newest MAX_DEVICES devices with a valid mark, never a throw; `keep` (the writer itself) always
 * stays (re-review N7), so far-future marks of other devices can never push it out.
 */
export function cappedDevices(
  devices: Readonly<Record<string, DeviceSeen>>,
  keep?: string,
): Readonly<Record<string, DeviceSeen>> {
  const valid = Object.entries(devices).filter(
    ([id, seen]) => id.length > 0 && id.length <= 64 && deviceSeenSchema.safeParse(seen).success,
  );
  const own = valid.filter(([id]) => id === keep);
  const others = valid
    .filter(([id]) => id !== keep)
    .toSorted(([, a], [, b]) => Date.parse(b.lastSyncedAt) - Date.parse(a.lastSyncedAt))
    .slice(0, MAX_DEVICES - own.length);
  return Object.fromEntries([...own, ...others]);
}

function allTexts(data: SyncData, passthrough: Passthrough, vectors: NoteVectors) {
  return PAYLOAD_PARTS.map((part) => {
    const own =
      part === 'notes'
        ? data.notes.map((note) => ({ ...note, vv: vectors.get(note.repoId) ?? {} }))
        : data[part];
    const records = [...validated(part, own), ...(passthrough[part] ?? [])];
    return [part, partTexts(part, records)] as const;
  });
}

/**
 * The files of the payload, or the reason it cannot be written. The only way a payload is
 * serialized: the privacy filter always runs here first (re-review N1, gist-privacy.ts).
 */
export function buildPayload(
  input: SyncData,
  header: PayloadHeader,
  privacy: PrivacyFacts,
  /** Each note's version vector (third fix round): required, so no write path sends none. */
  vectors: NoteVectors,
  passthrough: Passthrough = {},
): Result<PayloadFiles, PayloadError> {
  const data = withLocalPrivacy(input, privacy, header.deviceId);
  let texts: readonly (readonly [PayloadPart, readonly string[]])[];
  try {
    texts = allTexts(data, passthrough, vectors);
  } catch (thrown) {
    if (thrown instanceof PayloadRefusal) {
      return err(payloadError(thrown.code));
    }
    throw thrown;
  }
  const named = texts.map(
    ([part, list]) =>
      [part, list.map((text, i) => [partFileName(part, i), text] as const)] as const,
  );
  const files = Object.fromEntries(named.map(([part, list]) => [part, list.map(([n]) => n)]));
  const meta = JSON.stringify({
    format: GIST_FORMAT,
    schemaVersion: GIST_SCHEMA_VERSION,
    ...header,
    devices: cappedDevices(data.devices, header.deviceId),
    files,
  });
  const parts = Object.fromEntries(named.flatMap(([, list]) => list));
  const all = { ...parts, [META_FILE]: meta };
  // The PATCH body: every content escaped inside one JSON object (gist-files.ts).
  const bytes = utf8Bytes(
    JSON.stringify({
      files: Object.fromEntries(Object.entries(all).map(([n, content]) => [n, { content }])),
    }),
  );
  if (bytes > GIST_PATCH_MAX_BYTES || Object.keys(all).length > GIST_MAX_FILES) {
    return err(payloadError('too-large'));
  }
  return ok({
    files: all,
    meta,
    parts,
    texts: Object.fromEntries(texts) as Record<PayloadPart, readonly string[]>,
    bytes,
    nearLimit: bytes > GIST_PATCH_WARN_BYTES,
  });
}
