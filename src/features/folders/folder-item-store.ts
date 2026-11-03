// Repositories in folders (FR-06, T4.04).
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { FolderItem } from '@/shared/db/types';
import type { UserStoreDeps, UserStoreError } from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import type { Result } from '@/shared/result';
import type { WriteMeta } from '@/shared/sync-meta/sync-meta';

export type FolderItemError =
  { readonly code: 'folder-not-found'; readonly messageKey: MessageKey } | UserStoreError;

export interface FolderItemStore {
  readonly listByFolder: (folderId: string) => Promise<readonly FolderItem[]>;
  readonly listByRepo: (repoId: number) => Promise<readonly FolderItem[]>;
  readonly listLive: () => Promise<readonly FolderItem[]>;
  readonly findAll: () => Promise<readonly FolderItem[]>;
  readonly add: (folderId: string, repoId: number) => Promise<Result<FolderItem, FolderItemError>>;
  readonly addMany: (
    folderId: string,
    repoIds: readonly number[],
  ) => Promise<Result<readonly FolderItem[], FolderItemError>>;
  readonly remove: (folderId: string, repoId: number) => Promise<Result<void, FolderItemError>>;
  readonly setFolders: (
    repoId: number,
    folderIds: readonly string[],
  ) => Promise<Result<readonly FolderItem[], FolderItemError>>;
}

function notImplemented(): never {
  throw new Error('not implemented');
}

export const addFolderMembers: (
  db: RepoOrganizerDb,
  meta: WriteMeta,
  folderId: string,
  repoIds: readonly number[],
) => Promise<readonly FolderItem[]> = notImplemented;

export const removeFolderMembers: (
  db: RepoOrganizerDb,
  meta: WriteMeta,
  folderId: string,
) => Promise<number> = notImplemented;

export const createFolderItemStore: (db: RepoOrganizerDb, deps?: UserStoreDeps) => FolderItemStore =
  notImplemented;
