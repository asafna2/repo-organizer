// T8.06 (PRD 3.7): the Gist sync run. Not built yet.
import type { GistSyncError } from '@/shared/db/gist-types';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { GitHubClient } from '@/features/github-api/http-client';
import type { RawReader } from '@/features/github-api/gist-api';
import type { Logger } from '@/shared/logger';
import type { SyncMetaSource } from '@/shared/sync-meta/sync-meta';
import type { Clock } from '@/shared/time/clock';

export interface GistSyncDeps {
  readonly db: RepoOrganizerDb;
  readonly client: GitHubClient;
  readonly raw: RawReader;
  readonly meta: SyncMetaSource;
  readonly clock: Clock;
  readonly appVersion: string;
  readonly newId?: () => string;
  readonly logger?: Logger;
}

export type GistSyncOutcome =
  | {
      readonly status: 'synced';
      /** Whether this run wrote the gist. */
      readonly pushed: boolean;
      /** Records written on this device. */
      readonly written: number;
      readonly conflicts: number;
      readonly repairs: number;
      readonly attempts: number;
    }
  | { readonly status: 'off' }
  | { readonly status: 'failed'; readonly error: GistSyncError; readonly disabled: boolean };

export const runGistSync: (deps: GistSyncDeps) => Promise<GistSyncOutcome> = () =>
  Promise.reject(new Error('Not built yet.'));

export const enableGistSync: (deps: GistSyncDeps) => Promise<GistSyncOutcome> = () =>
  Promise.reject(new Error('Not built yet.'));

export const disableGistSync: (db: RepoOrganizerDb) => Promise<void> = () =>
  Promise.reject(new Error('Not built yet.'));
