// Zod schemas of the Phase 4 folder records (PRD 3.3, FR-18, T4.14). The stores validate every
// record with them before they write it (PRD 3.4), and the export and import reuse them at their
// boundary. A record schema checks one record; the rules between records (no cycle, at most four
// levels, no two siblings of one name) are checked over the whole tree in folder-tree.ts.
import { z } from 'zod';
import type { Folder, FolderItem } from '@/shared/db/types';
import {
  isoDateTimeSchema,
  recordIdSchema,
  repoIdSchema,
  syncMetaShape,
  USER_DATA_LIMITS,
} from '@/shared/db/user-schema';
import { FOLDER_NAME_MAX, folderNameKey } from './folder-name';

/**
 * The longest folder description, which the folder page shows as the folder's note (try-out
 * 2026-11-08, round 2): as long as a repository note. It was 500, so older files still pass.
 */
export const FOLDER_DESCRIPTION_MAX = USER_DATA_LIMITS.noteBody;
/** GitHub Lists names have at most 32 characters (D44). */
export const GITHUB_LIST_NAME_MAX = 32;

const githubListSchema = z
  .object({
    listId: z.string().min(1).max(100),
    name: z.string().min(1).max(GITHUB_LIST_NAME_MAX),
    isPrivate: z.boolean(),
    lastPushedAt: isoDateTimeSchema.nullable(),
  })
  .readonly();

/** A `folders` record: a name that is not blank after cleaning, and never its own parent. */
export const folderRecordSchema: z.ZodType<Folder> = z
  .object({
    id: recordIdSchema,
    parentId: recordIdSchema.nullable(),
    name: z
      .string()
      .min(1)
      .max(FOLDER_NAME_MAX)
      .refine((name) => folderNameKey(name) !== ''),
    description: z.string().max(FOLDER_DESCRIPTION_MAX).nullable(),
    position: z.number(),
    githubList: githubListSchema.nullable(),
    ...syncMetaShape,
  })
  .refine((folder) => folder.parentId !== folder.id, {
    message: 'A folder cannot be its own parent.',
    path: ['parentId'],
  })
  .readonly();

/** A `folderItems` record: one repository in one folder, with its own tombstone. */
export const folderItemRecordSchema: z.ZodType<FolderItem> = z
  .object({
    folderId: recordIdSchema,
    repoId: repoIdSchema,
    ...syncMetaShape,
  })
  .readonly();
