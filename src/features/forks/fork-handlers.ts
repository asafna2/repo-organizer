// Round 3, the user's item 17 (T11.06 brought forward): the dashboard's "Check now" for fork
// status (`forks/refresh`, extension pages only, PRD 3.2). It checks the fork it names, or every
// own fork, also when the last check is fresh (fork-refresh.ts `force`), through the stored token.
// Code review L7 (round 3): a run still in flight, of "Check now" or of the daily sync, is joined,
// so a second "Check now" sends no request of its own.
import { storedTokenClient } from '@/features/corpus/sync-clients';
import type { GitHubClient } from '@/features/github-api/http-client';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { MessageDefinitions } from '@/shared/messaging/protocol';
import type { MessageHandlers } from '@/shared/messaging/router';
import { err, ok } from '@/shared/result';
import { systemClock, type Clock } from '@/shared/time/clock';
import { runForkRefresh } from './fork-refresh';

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
  return {
    'forks/refresh': async ({ repoId }) => {
      const client = await rest();
      if (client === null) {
        return err('errors.sync.noToken');
      }
      const repoIds = repoId === undefined ? {} : { repoIds: [repoId] };
      const run = runForkRefresh({ db, client, clock }, { force: true, ...repoIds });
      const { checked, failed, stopped } = await run;
      return ok({ checked, failed, stopped });
    },
  };
}
