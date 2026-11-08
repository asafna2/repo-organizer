// Tag names (FR-03, T3.04). One vocabulary serves every source, so spellings that differ only in
// Unicode composition, spacing or case are the same tag: the name is kept as typed (composed,
// trimmed, single spaced) and `normalized`, its lower-case form, is what must be unique. Hebrew
// has no case and is kept as it is, niqqud included. Invisible bidi marks, other format
// characters and control characters, which pasted Hebrew text often carries, are dropped so they
// cannot make two names look alike; the rule itself lives in shared/db/tag-name.ts, where the
// record schema checks files with it too (review M6, L3).
import { cleanTagName } from '@/shared/db/tag-name';
import { USER_DATA_LIMITS } from '@/shared/db/user-schema';
import { err, ok, type Result } from '@/shared/result';

export { cleanTagName } from '@/shared/db/tag-name';

/** PRD 3.3: a tag name has at most 40 characters (UTF-16 code units, after cleaning). */
export const TAG_NAME_MAX = USER_DATA_LIMITS.tagName;

export type TagNameIssue = 'empty' | 'too-long';

export interface TagName {
  readonly name: string;
  readonly normalized: string;
}

/** The comparison key of a name: the clean name in lower case. */
export function normalizeTagName(input: string): string {
  return cleanTagName(input).toLowerCase();
}

/** The clean name and its key, or why the name cannot be used. */
export function parseTagName(input: string): Result<TagName, TagNameIssue> {
  const name = cleanTagName(input);
  if (name === '') {
    return err('empty');
  }
  if (name.length > TAG_NAME_MAX) {
    return err('too-long');
  }
  return ok({ name, normalized: name.toLowerCase() });
}
