// The files of the sync gist (Gate G7 conservative branch; decisions of 2026-11-19 and of the two
// fix rounds; PRD 3.7). The payload is split by entity into stable names,
// `repo-organizer.<entity>.json`, then `repo-organizer.<entity>.2.json`, `.3.json`, ... for an entity
// past one part. A push is ONE PATCH: the meta file and every part it names, plus a null for each
// part the pulled meta named that is no longer used (gist-push.ts), so a reader never sees a meta
// file of one write with parts of another.
//
// Size rules. GitHub sends a file's content inline only up to about 1 MB and cuts larger ones; the
// raw URL is never read (the release CSP allows only the API), so each part stays under
// GIST_FILE_MAX_BYTES and FILE_MAX_RECORDS records (the reader's cap), and a single record too large
// for that refuses the payload. The whole PATCH body (every content escaped inside one JSON
// object) stays under GIST_PATCH_MAX_BYTES, well below anything GitHub is known to accept; a
// larger payload is refused before anything is written. One past 80% of it is reported.
import type { PayloadPart } from './gist-payload';

export const GIST_FILE_TARGET_BYTES = 800 * 1024;
/** No part is ever larger: well under the 1 MB GitHub sends inline. */
export const GIST_FILE_MAX_BYTES = 900 * 1024;
/** The most records of one part file, written and read. */
export const FILE_MAX_RECORDS = 2000;
/** The largest PATCH body a push sends (second fix round: unverified GitHub limits avoided). */
export const GIST_PATCH_MAX_BYTES = 4 * 1024 * 1024;
export const GIST_PATCH_WARN_BYTES = Math.floor(GIST_PATCH_MAX_BYTES * 0.8);
/** GitHub lists at most 300 files of a gist in one answer; stay well below. */
export const GIST_MAX_FILES = 120;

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

/** A part file name: entity, then the part number from 2 on. */
export const PART_FILE = /^repo-organizer\.([a-z-]+)(?:\.(\d{1,3}))?\.json$/u;

const encoder = new TextEncoder();

export function utf8Bytes(text: string): number {
  return encoder.encode(text).byteLength;
}

/** The file of part `index` (0 first) of an entity. */
export function partFileName(part: PayloadPart, index: number): string {
  return index === 0
    ? `repo-organizer.${PART_NAMES[part]}.json`
    : `repo-organizer.${PART_NAMES[part]}.${String(index + 1)}.json`;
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
