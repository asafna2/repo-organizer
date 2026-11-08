// Folders in an import file (FR-05, FR-18; T4.09, T4.14). A folder record of an older file gets
// the tree fields before its schema check: without `parentId` it lands at the top level, and
// without `position` it takes its `sortOrder` (the flat order of v1) or its place in the file.
// After the records pass, the live folders must form a valid tree (folder-tree.ts): a file with
// a cycle, a level 5 folder, two siblings of one name or a missing parent is refused whole, and
// the error names the first folder that breaks a rule. Tombstones are not part of the tree.
import { z } from 'zod';
import { findTreeIssue } from '@/features/folders/folder-tree';
import { POSITION_STEP } from '@/features/links/link-order';
import type { ExportFile } from '@/shared/db/types';
import { invalidTree, type ImportFileError } from './import-errors';

const rawKeysSchema = z.record(z.string(), z.unknown());

/** The raw folders with the tree fields an older file may lack; other values are left as they are. */
export function withFolderDefaults(folders: readonly unknown[]): readonly unknown[] {
  return folders.map((raw, index) => {
    const parsed = rawKeysSchema.safeParse(raw);
    if (!parsed.success) {
      return raw;
    }
    const keys = parsed.data;
    const sortOrder = typeof keys.sortOrder === 'number' ? keys.sortOrder : null;
    return {
      ...keys,
      parentId: keys.parentId ?? null,
      position: keys.position ?? sortOrder ?? (index + 1) * POSITION_STEP,
      description: keys.description ?? null,
      githubList: keys.githubList ?? null,
    };
  });
}

/** The first rule of the folder tree that the file's live folders break, as an error; or null. */
export function findTreeError(file: ExportFile): ImportFileError | null {
  const issue = findTreeIssue(file.folders);
  if (issue === null) {
    return null;
  }
  const index = file.folders.findIndex((folder) => folder.id === issue.folderId);
  return invalidTree({ collection: 'folders', index, id: issue.folderId }, issue.kind);
}
