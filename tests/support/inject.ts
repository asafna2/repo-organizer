import { fakeBrowser } from 'wxt/testing/fake-browser';
import type { RepoOrganizerDb } from '../../src/shared/db/db';
import { createLogger } from '../../src/shared/logger';
import {
  messageDefinitions,
  type MessageDefinitions,
  type SenderInfo,
} from '../../src/shared/messaging/protocol';
import {
  createProtocolRouter,
  type MessageHandlers,
  type MessageRouter,
} from '../../src/shared/messaging/router';
import { storedRepo } from '../fixtures/corpus';

// Shared helpers for the Phase 7 background handlers: senders, a router on the app protocol, and
// a small library of repositories (owner `example-user`, plus `example-org`).

export const RUNTIME_ID = fakeBrowser.runtime.id;
export const EXTENSION_ORIGIN = fakeBrowser.runtime.getURL('/');

/** The top frame of a github.com page, as Chrome reports it; with `tabId`, its tab too. */
export function githubSender(pathAndQuery: string, tabId?: number): SenderInfo {
  return {
    id: RUNTIME_ID,
    url: `https://github.com${pathAndQuery}`,
    origin: 'https://github.com',
    frameId: 0,
    ...(tabId === undefined ? {} : { tab: { id: tabId } }),
  };
}

export const DASHBOARD_SENDER: SenderInfo = {
  id: RUNTIME_ID,
  url: fakeBrowser.runtime.getURL('/dashboard.html'),
};

export const FOREIGN_SENDER: SenderInfo = { id: RUNTIME_ID, url: 'https://example.test/x/y' };

export function appRouter(handlers: MessageHandlers<MessageDefinitions>): MessageRouter {
  return createProtocolRouter(messageDefinitions, {
    handlers,
    runtimeId: RUNTIME_ID,
    extensionOrigin: EXTENSION_ORIGIN,
    logger: createLogger({ dev: false }),
  });
}

/** Sends `{ type, payload }` from `sender` through `router`. */
export function ask(
  router: MessageRouter,
  sender: SenderInfo,
  type: string,
  payload: unknown,
): Promise<unknown> {
  return router.handle({ type, payload }, sender);
}

/**
 * Repositories 1 (starred), 2 (owned), 3 (starred, gone) and 10 (`example-org/toolkit`,
 * starred); repository 4 is only saved (no row).
 */
export async function seedRepos(db: RepoOrganizerDb): Promise<void> {
  await db.repos.bulkPut([
    storedRepo(1),
    storedRepo(2, { sources: { starred: false, owned: true }, starredAt: null }),
    storedRepo(3, { status: 'gone', goneAt: '2026-11-01T00:00:00Z' }),
    storedRepo(10, {
      fullName: 'example-org/toolkit',
      ownerLogin: 'example-org',
      htmlUrl: 'https://github.com/example-org/toolkit',
    }),
  ]);
}
