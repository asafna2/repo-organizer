// Round 3, the user's item 17: the dashboard's "Check now". Not written yet: see the test.
import { storedTokenClient } from '@/features/corpus/sync-clients';
import type { GitHubClient } from '@/features/github-api/http-client';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { MessageDefinitions } from '@/shared/messaging/protocol';
import type { MessageHandlers } from '@/shared/messaging/router';
import { err } from '@/shared/result';
import type { Clock } from '@/shared/time/clock';

export interface ForkHandlerDeps {
  readonly db?: RepoOrganizerDb;
  /** The REST client of the stored token, or null when none is stored. */
  readonly rest?: () => Promise<GitHubClient | null>;
  readonly clock?: Clock;
}

export function createForkHandlers(
  deps: ForkHandlerDeps = {},
): MessageHandlers<MessageDefinitions> {
  const rest = deps.rest ?? storedTokenClient;
  return {
    'forks/refresh': async () =>
      (await rest()) === null ? err('errors.sync.noToken') : err('errors.messaging.failed'),
  };
}
