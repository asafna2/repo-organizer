// Folders (FR-06, FR-18; T4.03, T4.14, T4.17 store actions, T4.13 deletion of folder links).
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Folder } from '@/shared/db/types';
import type { UserStoreDeps, UserStoreError } from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import type { Result } from '@/shared/result';
import type { FolderNameIssue } from './folder-name';

export type FolderError =
  | {
      readonly code: 'invalid-name';
      readonly issue: FolderNameIssue;
      readonly max: number;
      readonly messageKey: MessageKey;
    }
  | { readonly code: 'description-too-long'; readonly max: number; readonly messageKey: MessageKey }
  | { readonly code: 'duplicate-name'; readonly existing: Folder; readonly messageKey: MessageKey }
  | { readonly code: 'too-deep'; readonly max: number; readonly messageKey: MessageKey }
  | { readonly code: 'into-itself'; readonly messageKey: MessageKey }
  | { readonly code: 'parent-not-found'; readonly messageKey: MessageKey }
  | { readonly code: 'not-found'; readonly messageKey: MessageKey }
  | UserStoreError;

export interface NewFolderInput {
  readonly name: string;
  readonly parentId?: string | null;
  readonly description?: string | null;
}

export interface FolderRemoval {
  readonly removed: Folder;
  readonly lifted: readonly Folder[];
  readonly items: number;
  readonly links: number;
}

export interface FolderStore {
  readonly list: () => Promise<readonly Folder[]>;
  readonly findAll: () => Promise<readonly Folder[]>;
  readonly findById: (id: string) => Promise<Folder | null>;
  readonly create: (input: NewFolderInput) => Promise<Result<Folder, FolderError>>;
  readonly rename: (id: string, name: string) => Promise<Result<Folder, FolderError>>;
  readonly setDescription: (
    id: string,
    description: string | null,
  ) => Promise<Result<Folder, FolderError>>;
  readonly move: (
    id: string,
    parentId: string | null,
    toIndex?: number,
  ) => Promise<Result<Folder, FolderError>>;
  readonly remove: (id: string) => Promise<Result<FolderRemoval, FolderError>>;
}

function notImplemented(): never {
  throw new Error('not implemented');
}

export const createFolderStore: (db: RepoOrganizerDb, deps?: UserStoreDeps) => FolderStore =
  notImplemented;
