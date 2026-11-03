import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Tag, TagColor } from '@/shared/db/types';
import type { UserStoreDeps, UserStoreError } from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import type { Result } from '@/shared/result';
import type { TagNameIssue } from './tag-normalize';

export type TagError =
  | {
      readonly code: 'invalid-name';
      readonly issue: TagNameIssue;
      readonly messageKey: MessageKey;
    }
  | { readonly code: 'exists'; readonly existing: Tag; readonly messageKey: MessageKey }
  | {
      readonly code: 'merge-suggested';
      readonly source: Tag;
      readonly target: Tag;
      readonly messageKey: MessageKey;
    }
  | { readonly code: 'not-found'; readonly messageKey: MessageKey }
  | { readonly code: 'same-tag'; readonly messageKey: MessageKey }
  | UserStoreError;

export interface TagStore {
  readonly list: () => Promise<readonly Tag[]>;
  readonly findAll: () => Promise<readonly Tag[]>;
  readonly findById: (id: string) => Promise<Tag | null>;
  readonly findByName: (name: string) => Promise<Tag | null>;
  readonly create: (name: string, color?: TagColor | null) => Promise<Result<Tag, TagError>>;
  readonly ensure: (name: string) => Promise<Result<Tag, TagError>>;
  readonly rename: (id: string, name: string) => Promise<Result<Tag, TagError>>;
  readonly setColor: (id: string, color: TagColor | null) => Promise<Result<Tag, TagError>>;
  readonly merge: (sourceId: string, targetId: string) => Promise<Result<Tag, TagError>>;
  readonly remove: (id: string) => Promise<Result<void, TagError>>;
}

export function createTagStore(db: RepoOrganizerDb, deps: UserStoreDeps = {}): TagStore {
  throw new Error(`not implemented: ${typeof db} ${typeof deps}`);
}
