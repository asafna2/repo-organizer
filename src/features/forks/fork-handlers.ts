// Round 3, the user's item 17 (T11.06 brought forward): the dashboard's "Check now" for fork
// status (`forks/refresh`, extension pages only, PRD 3.2). It checks the fork it names, or every
// own fork, also when the last check is fresh (fork-refresh.ts `force`), through the stored token.
// A check still running is joined: a second "Check now" sends no request of its own.
import { storedTokenClient } from '@/features/corpus/sync-clients';
import type { GitHubClient } from '@/features/github-api/http-client';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { MessageDefinitions } from '@/shared/messaging/protocol';
import type { MessageHandlers } from '@/shared/messaging/router';
import { err, ok } from '@/shared/result';
import { systemClock, type Clock } from '@/shared/time/clock';
import { refreshForkStatus, type ForkRefreshResult } from './fork-refresh';

export interface ForkHandlerDeps {
  /** The shared database by default. */
  readonly db?: RepoOrganizerDb;
  /** The REST client of the stored token, or null when none is stored. */
  readonly rest?: () => Promise<GitHubClient | null>;
  readonly clock?: Clock;
}

export function createForkHandlers(
  deps: ForkHandlerDeps = {},
): MessageHandlers<MessageDefinitions> {
  const db = deps.db ?? getDb();
  const rest = deps.rest ?? storedTokenClient;
  const clock = deps.clock ?? systemClock;
  let running: { readonly key: string; readonly done: Promise<ForkRefreshResult> } | null = null;
  return {
    'forks/refresh': async ({ repoId }) => {
      const client = await rest();
      if (client === null) {
        return err('errors.sync.noToken');
      }
      const key = repoId === undefined ? 'all' : String(repoId);
      if (running?.key !== key) {
        const repoIds = repoId === undefined ? {} : { repoIds: [repoId] };
        const done = refreshForkStatus({ db, client, clock }, { force: true, ...repoIds });
        const mine = { key, done };
        running = mine;
        void done.finally(() => {
          running = running === mine ? null : running;
        });
      }
      const { checked, failed, stopped } = await running.done;
      return ok({ checked, failed, stopped });
    },
  };
}
