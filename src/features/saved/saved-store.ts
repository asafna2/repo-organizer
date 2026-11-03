import type { RepoOrganizerDb } from '@/shared/db/db';
import type { SavedRepo } from '@/shared/db/types';
import type { UserStoreDeps, UserStoreError } from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import type { Result } from '@/shared/result';

export interface SaveRepoInput {
  readonly repoId: number;
  readonly nodeId: string | null;
  readonly fullName: string;
  readonly importBatchId?: string | null;
}

export type SavedError =
  { readonly code: 'already-sourced'; readonly messageKey: MessageKey } | UserStoreError;

export interface SavedStore {
  readonly get: (repoId: number) => Promise<SavedRepo | null>;
  readonly listLive: () => Promise<readonly SavedRepo[]>;
  readonly findAll: () => Promise<readonly SavedRepo[]>;
  readonly save: (input: SaveRepoInput) => Promise<Result<SavedRepo, SavedError>>;
  readonly remove: (repoId: number) => Promise<Result<void, SavedError>>;
}

export function createSavedStore(db: RepoOrganizerDb, deps: UserStoreDeps = {}): SavedStore {
  throw new Error(`not implemented: ${typeof db} ${typeof deps}`);
}
