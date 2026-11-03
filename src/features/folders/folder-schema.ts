// Zod schemas of the Phase 4 folder records (PRD 3.3, FR-18).
import { z } from 'zod';
import type { Folder, FolderItem } from '@/shared/db/types';

export const FOLDER_DESCRIPTION_MAX = 500;
export const GITHUB_LIST_NAME_MAX = 32;

function notImplemented<T>(): z.ZodType<T> {
  return z.custom<T>(() => {
    throw new Error('not implemented');
  });
}

export const folderRecordSchema: z.ZodType<Folder> = notImplemented<Folder>();

export const folderItemRecordSchema: z.ZodType<FolderItem> = notImplemented<FolderItem>();
