// D66: the file "Import a tag" was given, read and checked before anything else happens. A file
// over the limit is refused before it is read, so a huge file never fills the memory; then it must
// be JSON and a tag file of this version (tag-file-schema.ts).
import { err, type Result } from '@/shared/result';
import { parseTagFile, TAG_FILE_LIMITS, type TagFile, type TagFileIssue } from './tag-file-schema';

export type TagFileReadIssue = TagFileIssue | 'too-large' | 'not-json' | 'unreadable';

/** What the import needs of a chosen file (a `File`). */
export interface ChosenFile {
  readonly size: number;
  readonly text: () => Promise<string>;
}

async function textOf(file: ChosenFile): Promise<string | null> {
  try {
    return await file.text();
  } catch {
    return null;
  }
}

function jsonOf(text: string): { readonly value: unknown } | null {
  try {
    return { value: JSON.parse(text) as unknown };
  } catch {
    return null;
  }
}

/** The tag file in `file`, or why it is not one this version imports. */
export async function readTagFile(file: ChosenFile): Promise<Result<TagFile, TagFileReadIssue>> {
  if (file.size > TAG_FILE_LIMITS.bytes) {
    return err('too-large');
  }
  const text = await textOf(file);
  if (text === null) {
    return err('unreadable');
  }
  const json = jsonOf(text);
  return json === null ? err('not-json') : parseTagFile(json.value);
}
