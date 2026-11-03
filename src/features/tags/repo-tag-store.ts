import type { RepoOrganizerDb } from '@/shared/db/db';
import type { RepoTag, RepoTagOrigin } from '@/shared/db/types';
import type { UserStoreDeps, UserStoreError } from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import type { Result } from '@/shared/result';

export type RepoTagError =
  { readonly code: 'tag-not-found'; readonly messageKey: MessageKey } | UserStoreError;

export interface RepoTagStore {
  readonly listByRepo: (repoId: number) => Promise<readonly RepoTag[]>;
  readonly listLive: () => Promise<readonly RepoTag[]>;
  readonly findAll: () => Promise<readonly RepoTag[]>;
  readonly add: (
    repoId: number,
    tagId: string,
    origin?: RepoTagOrigin,
  ) => Promise<Result<RepoTag, RepoTagError>>;
  readonly remove: (repoId: number, tagId: string) => Promise<Result<void, RepoTagError>>;
  readonly setTags: (
    repoId: number,
    tagIds: readonly string[],
  ) => Promise<Result<readonly RepoTag[], RepoTagError>>;
}

export function createRepoTagStore(db: RepoOrganizerDb, deps: UserStoreDeps = {}): RepoTagStore {
  throw new Error(`not implemented: ${typeof db} ${typeof deps}`);
}
