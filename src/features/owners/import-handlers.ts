// The owner import messages (T7.23, FR-19). Stub: specified by import-handlers.test.ts.
import type { GitHubClient } from '@/features/github-api/http-client';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { MessageDefinitions } from '@/shared/messaging/protocol';
import type { MessageHandlers } from '@/shared/messaging/router';
import type { ImportScheduler } from './import-scheduler';

export interface ImportHandlerDeps {
  readonly db?: RepoOrganizerDb;
  readonly imports?: ImportScheduler;
  readonly rest?: () => Promise<GitHubClient | null>;
  readonly viewerLogin?: () => Promise<string | null>;
  readonly canWriteStars?: () => Promise<boolean>;
}

export const createImportHandlers: (
  deps?: ImportHandlerDeps,
) => MessageHandlers<MessageDefinitions> = () => ({});
