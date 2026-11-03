// The one rule for tag names (FR-03, T3.04; review M6, L3), shared by the tag store, the record
// schema that import and Gist sync check files with, and search. It lives here, not in
// features/tags, so that user-schema.ts can use it without an import cycle. A name is kept as
// typed but composed (NFC), trimmed and single spaced; invisible characters are dropped so two
// names cannot look alike: control characters (\p{Cc}) and format characters (\p{Cf}: bidi marks
// and isolates, zero-width space, word joiner, soft hyphen, ...). ZWNJ (U+200C) and ZWJ (U+200D)
// stay: they change the spelling of Persian and Arabic words and join emoji sequences.
// `normalized`, the lower-case name, is what makes two tags the same tag.

/** PRD 3.3: a tag name has at most 40 characters (UTF-16 code units, after cleaning). */
export const TAG_NAME_LIMIT = 40;

const WHITESPACE_RUNS = /\s+/gu;
const SPACE_RUNS = / {2,}/gu;
const INVISIBLE = /(?![‌‍])[\p{Cc}\p{Cf}]/gu;

/** The name as stored: NFC, invisible characters dropped, single spaces, trimmed. */
export function cleanTagName(input: string): string {
  return input
    .normalize('NFC')
    .replace(WHITESPACE_RUNS, ' ')
    .replace(INVISIBLE, '')
    .replace(SPACE_RUNS, ' ')
    .trim();
}

/** Whether `name` and `normalized` are what the tag store would store for `name`. */
export function isStoredTagName(name: string, normalized: string): boolean {
  return (
    name !== '' &&
    name.length <= TAG_NAME_LIMIT &&
    name === cleanTagName(name) &&
    normalized === name.toLowerCase()
  );
}
