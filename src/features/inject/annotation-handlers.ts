// The background's answers to the content script's annotation, tag, folder and dashboard
// messages (T7.06, T7.15). Stub: specified by annotation-handlers.test.ts.
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { UserStoreDeps } from '@/shared/db/user-store';
import type { MessageDefinitions } from '@/shared/messaging/protocol';
import type { MessageHandlers } from '@/shared/messaging/router';
import type { DashboardRoute } from '@/shared/navigation/open-dashboard';

export interface AnnotationHandlerDeps {
  /** The shared database by default. */
  readonly db?: RepoOrganizerDb;
  readonly storeDeps?: UserStoreDeps;
  readonly openDashboard?: (route?: DashboardRoute) => Promise<void>;
}

export const createAnnotationHandlers: (
  deps?: AnnotationHandlerDeps,
) => MessageHandlers<MessageDefinitions> = () => ({});
