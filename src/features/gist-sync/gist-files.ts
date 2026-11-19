// The files of the sync gist (Gate G7 conservative branch, decision of 2026-11-19; PRD 3.7). The
// payload is split by entity, `repo-organizer.<entity>.json`, and an entity whose records pass
// GIST_FILE_TARGET_BYTES goes on in parts `repo-organizer.<entity>.2.json`, `.3.json`, ...: GitHub
// sends a file's content inline only up to about 1 MB and cuts larger ones (`truncated`), so parts
// under that size come back whole and the raw URL is a fallback only. The size guard: a payload
// over GIST_PAYLOAD_MAX_BYTES or GIST_MAX_FILES files is refused before anything is written, and
// one past 80% of it is reported, so the screen can warn in time. The limit is derived from what
// a gist answer may hold (GIST_MAX_BODY_BYTES): GitHub sends every file's content inside one JSON
// answer, escaped (every quote and backslash doubles; UTF-8 text is sent as it is), so the limit
// keeps 2.5 times headroom and every gist a device writes can be read back.
import { GIST_MAX_BODY_BYTES } from '@/features/github-api/gist-api';
import type { PayloadPart } from './gist-payload';

export const GIST_FILE_TARGET_BYTES = 800 * 1024;
/** How much larger a gist answer may be than the payload in it (JSON escaping, metadata). */
export const GIST_ANSWER_HEADROOM = 2.5;
export const GIST_PAYLOAD_MAX_BYTES = Math.floor(GIST_MAX_BODY_BYTES / GIST_ANSWER_HEADROOM);
export const GIST_PAYLOAD_WARN_BYTES = Math.floor(GIST_PAYLOAD_MAX_BYTES * 0.8);
/** GitHub lists at most 300 files of a gist in one answer; stay well below. */
export const GIST_MAX_FILES = 200;
/** Room for the envelope of a part around its records. */
const ENVELOPE_BYTES = 1024;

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

/** The records in runs whose JSON stays under the target size; always at least one run. */
export function chunkRecords<T>(
  records: readonly T[],
  target: number = GIST_FILE_TARGET_BYTES,
): readonly (readonly T[])[] {
  const limit = target - ENVELOPE_BYTES;
  let starts: readonly number[] = [0];
  let bytes = 0;
  records.forEach((record, index) => {
    const size = utf8Bytes(JSON.stringify(record)) + 1;
    if (index > (starts.at(-1) ?? 0) && bytes + size > limit) {
      starts = [...starts, index];
      bytes = 0;
    }
    bytes += size;
  });
  return starts.map((start, index) => records.slice(start, starts[index + 1] ?? records.length));
}
