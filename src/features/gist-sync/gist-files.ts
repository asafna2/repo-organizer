// The files of the sync gist (Gate G7 conservative branch, decisions of 2026-11-19 and of the fix
// round; PRD 3.7). The payload is split by entity, and each entity into parts named after the write
// that made them: `repo-organizer.<entity>.<time>.<key>.<n>.json`. A push writes every part under
// new names first and the meta file that names them last (gist-push.ts), so a reader never sees a
// meta file naming parts of another write; old parts go only later, by age.
//
// Size rules. GitHub sends a file's content inline only up to about 1 MB and cuts larger ones; the
// raw URL is never read (the release CSP allows only the API), so a part must always come back
// whole: each stays under GIST_FILE_TARGET_BYTES and FILE_MAX_RECORDS records (the reader's cap),
// and a single record too large for that refuses the payload. The whole payload stays under
// GIST_PAYLOAD_MAX_BYTES and GIST_MAX_FILES, derived from what one gist answer may hold
// (GIST_MAX_BODY_BYTES): every content is escaped inside the JSON answer (quotes and backslashes
// double; UTF-8 text is sent as it is), and while a write is under way the gist holds two
// generations of parts. One past 80% of the limit is reported, so the screen can warn in time.
import { GIST_MAX_BODY_BYTES } from '@/features/github-api/gist-api';
import type { PayloadPart } from './gist-payload';

export const GIST_FILE_TARGET_BYTES = 800 * 1024;
/** No part is ever larger: well under the 1 MB GitHub sends inline. */
export const GIST_FILE_MAX_BYTES = 900 * 1024;
/** The most records of one part file, written and read. */
export const FILE_MAX_RECORDS = 2000;
/** How much larger a gist answer may be than the payload in it (JSON escaping, metadata). */
export const GIST_ANSWER_HEADROOM = 2.5;
/** Old and new parts sit side by side between a write and the cleanup after it. */
export const GIST_GENERATIONS = 2;
export const GIST_PAYLOAD_MAX_BYTES = Math.floor(
  GIST_MAX_BODY_BYTES / (GIST_ANSWER_HEADROOM * GIST_GENERATIONS),
);
export const GIST_PAYLOAD_WARN_BYTES = Math.floor(GIST_PAYLOAD_MAX_BYTES * 0.8);
/** GitHub lists at most 300 files of a gist in one answer: two generations stay below. */
export const GIST_MAX_FILES = 120;
/** A part no meta file names is deleted once its write is this old (it may still be in flight). */
export const STALE_PART_AGE_MS = 30 * 60_000;

const PART_NAMES: Readonly<Record<PayloadPart, string>> = {
  repoRefs: 'repo-refs',
  tags: 'tags',
  repoTags: 'repo-tags',
  notes: 'notes',
  followUps: 'follow-ups',
  folders: 'folders',
  folderItems: 'folder-items',
  links: 'links',
  savedRepos: 'saved-repos',
  importBatches: 'import-batches',
};

export const PAYLOAD_PARTS = Object.keys(PART_NAMES) as readonly PayloadPart[];

/** A part file name: entity, write time (base 36), write key, part number. */
export const PART_FILE =
  /^repo-organizer\.([a-z-]+)\.([a-z\d]{1,12})\.([a-z\d]{1,16})\.(\d{1,3})\.json$/u;

const encoder = new TextEncoder();

export function utf8Bytes(text: string): number {
  return encoder.encode(text).byteLength;
}

/** The key of a write in its part names: its time and its id, both made safe for a file name. */
export function writeKey(writeId: string, writtenAt: string): string {
  const id = writeId
    .toLowerCase()
    .replace(/[^a-z\d]/gu, '')
    .slice(0, 16);
  return `${Date.parse(writtenAt).toString(36)}.${id === '' ? 'x' : id}`;
}

/** The file of part `index` (0 first) of an entity, for the write `key`. */
export function partFileName(part: PayloadPart, key: string, index: number): string {
  return `repo-organizer.${PART_NAMES[part]}.${key}.${String(index + 1)}.json`;
}

/** When the write of a part file was made (epoch ms), or null for another kind of file. */
export function partWrittenAt(name: string): number | null {
  const time = PART_FILE.exec(name)?.[2];
  return time === undefined ? null : parseInt(time, 36);
}

/** The records in runs under the target size and the record cap; always at least one run. */
export function chunkRecords<T>(
  records: readonly T[],
  target: number = GIST_FILE_TARGET_BYTES,
): readonly (readonly T[])[] {
  const limit = target - 1024;
  let starts: readonly number[] = [0];
  let bytes = 0;
  records.forEach((record, index) => {
    const size = utf8Bytes(JSON.stringify(record)) + 1;
    const start = starts.at(-1) ?? 0;
    const full = index - start >= FILE_MAX_RECORDS || bytes + size > limit;
    if (index > start && full) {
      starts = [...starts, index];
      bytes = 0;
    }
    bytes += size;
  });
  return starts.map((start, index) => records.slice(start, starts[index + 1] ?? records.length));
}
