// Folder names (FR-18). A name is unique among its siblings only, compared after trim, NFC and
// case folding, like tag names (tags/tag-normalize.ts).
import type { Result } from '@/shared/result';

export const FOLDER_NAME_MAX = 100;

export type FolderNameIssue = 'empty' | 'too-long';

export interface FolderName {
  readonly name: string;
  readonly key: string;
}

function notImplemented(): never {
  throw new Error('not implemented');
}

export const cleanFolderName: (input: string) => string = notImplemented;

export const folderNameKey: (input: string) => string = notImplemented;

export const parseFolderName: (input: string) => Result<FolderName, FolderNameIssue> =
  notImplemented;

export const suffixedFolderName: (name: string, takenKeys: ReadonlySet<string>) => string =
  notImplemented;
