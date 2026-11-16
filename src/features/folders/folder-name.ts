// Folder names (FR-18, T4.14). A name is unique among its siblings only, never globally, and two
// names are the same when they match after cleaning and case folding, like tag names: the name is
// kept as typed (NFC, trimmed, single spaced, invisible bidi marks dropped) and its lower-case
// form is the key siblings compare. When a move or a deletion puts two folders of one name side
// by side, the one that moved gets " (2)", or the first free number after it (D42).
import { cleanTagName } from '@/features/tags/tag-normalize';
import { USER_DATA_LIMITS } from '@/shared/db/user-schema';
import { err, ok, type Result } from '@/shared/result';

/**
 * The longest folder name, in UTF-16 code units after cleaning. The PRD sets no limit. One source
 * with the github.com messages, which must not reach this module (code review L7 of 2026-11-12).
 */
export const FOLDER_NAME_MAX = USER_DATA_LIMITS.folderName;

export type FolderNameIssue = 'empty' | 'too-long';

export interface FolderName {
  readonly name: string;
  /** What two sibling names compare: the clean name in lower case. */
  readonly key: string;
}

/** The name as stored: NFC, invisible marks dropped, single spaces, trimmed. */
export function cleanFolderName(input: string): string {
  return cleanTagName(input);
}

/** The comparison key of a name among its siblings. */
export function folderNameKey(input: string): string {
  return cleanFolderName(input).toLowerCase();
}

/** The clean name and its key, or why the name cannot be used. */
export function parseFolderName(input: string): Result<FolderName, FolderNameIssue> {
  const name = cleanFolderName(input);
  if (name === '') {
    return err('empty');
  }
  if (name.length > FOLDER_NAME_MAX) {
    return err('too-long');
  }
  return ok({ name, key: name.toLowerCase() });
}

/** `name (2)`, `name (3)`, ...: the first whose key is not taken; the base is cut to fit. */
export function suffixedFolderName(name: string, takenKeys: ReadonlySet<string>): string {
  for (let number = 2; ; number += 1) {
    const suffix = ` (${String(number)})`;
    const base = name.slice(0, FOLDER_NAME_MAX - suffix.length).trimEnd();
    const candidate = `${base}${suffix}`;
    if (!takenKeys.has(folderNameKey(candidate))) {
      return candidate;
    }
  }
}
