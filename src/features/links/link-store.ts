import type { RepoOrganizerDb } from '@/shared/db/db';
import type { Link } from '@/shared/db/types';
import type { UserStoreDeps, UserStoreError } from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import type { Result } from '@/shared/result';
import type { LinkUrlIssue } from './link-schema';

export const MAX_LINKS_PER_OWNER = 50;

export type LinkOwner = { readonly repoId: number } | { readonly folderId: string };

export interface LinkInput {
  readonly url: string;
  readonly title?: string;
}

export type LinkError =
  | { readonly code: 'invalid-url'; readonly issue: LinkUrlIssue; readonly messageKey: MessageKey }
  | { readonly code: 'title-too-long'; readonly max: number; readonly messageKey: MessageKey }
  | { readonly code: 'limit'; readonly max: number; readonly messageKey: MessageKey }
  | { readonly code: 'duplicate'; readonly existingId: string; readonly messageKey: MessageKey }
  | { readonly code: 'not-found'; readonly messageKey: MessageKey }
  | UserStoreError;

export interface LinkStore {
  readonly listByOwner: (owner: LinkOwner) => Promise<readonly Link[]>;
  readonly listLive: () => Promise<readonly Link[]>;
  readonly findAll: () => Promise<readonly Link[]>;
  readonly add: (owner: LinkOwner, input: LinkInput) => Promise<Result<Link, LinkError>>;
  readonly updateTitle: (id: string, title: string) => Promise<Result<Link, LinkError>>;
  readonly remove: (id: string) => Promise<Result<void, LinkError>>;
  readonly move: (id: string, toIndex: number) => Promise<Result<readonly Link[], LinkError>>;
}

export function createLinkStore(db: RepoOrganizerDb, deps: UserStoreDeps = {}): LinkStore {
  throw new Error(`not implemented: ${typeof db} ${typeof deps}`);
}
