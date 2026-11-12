import type { GraphQLClient } from '@/features/github-api/graphql-client';
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { UserStoreDeps } from '@/shared/db/user-store';
import type { MessageDefinitions } from '@/shared/messaging/protocol';
import type { MessageHandlers } from '@/shared/messaging/router';
import type { DashboardRoute } from '@/shared/navigation/open-dashboard';
import type { Clock } from '@/shared/time/clock';

export const QUICK_SAVE_LIMIT = { max: 6, windowMs: 60_000 } as const;

export interface QuickSaveHandlerDeps {
  readonly db?: RepoOrganizerDb;
  readonly storeDeps?: UserStoreDeps;
  readonly graphql?: () => Promise<GraphQLClient | null>;
  readonly openDashboard?: (route: DashboardRoute) => Promise<void>;
  readonly clock?: Clock;
}

export function createQuickSaveHandlers(
  deps: QuickSaveHandlerDeps = {},
): MessageHandlers<MessageDefinitions> {
  return deps.db === undefined ? {} : {};
}
