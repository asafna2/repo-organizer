// The background's annotations/state for the tests of the closed panel's library state
// (annotation-state.test.ts, library-summary.test.ts): a router with the annotation handlers, an
// ask from a repository page, and the answers of a repository in the library and outside it.
import { vi } from 'vitest';
import { createAnnotationHandlers } from '../../src/features/inject/annotation-handlers';
import type { RepoOrganizerDb } from '../../src/shared/db/db';
import type { MessageRouter } from '../../src/shared/messaging/router';
import { appRouter, ask, githubSender } from './inject';
import { testStoreDeps } from './user-data';

export function stateRouter(db: RepoOrganizerDb): MessageRouter {
  const { meta, newId } = testStoreDeps(db, 'h');
  return appRouter(
    createAnnotationHandlers({
      db,
      storeDeps: { meta, newId },
      openDashboard: vi.fn(() => Promise.resolve()),
      viewerLogin: () => Promise.resolve('example-user'),
    }),
  );
}

export interface StateAsk {
  readonly page?: string;
  readonly tabId?: number;
  readonly on?: MessageRouter;
}

/** annotations/state for `fullName`, asked from its own page in tab 1 unless `options` say. */
export function askState(db: RepoOrganizerDb, fullName: string, options: StateAsk = {}) {
  const { page = `/${fullName}`, tabId = 1, on = stateRouter(db) } = options;
  return ask(on, githubSender(page, tabId), 'annotations/state', { fullName });
}

/** D60: a summary with no note start and no links. */
export const NOTHING_DRAWN = { noteStart: null, noteCut: false, links: [], linkCount: 0 };
/** The summary of a repository in the library with nothing on it. */
export const UNSORTED = { items: [], moreCount: 0, ...NOTHING_DRAWN };
const NO_FORK = { fork: null, upstreamFork: null };
/** The state of a repository in the library with nothing on it, and of one outside it. */
export const IN = { inLibrary: true, ...NO_FORK, summary: UNSORTED };
export const OUT = { inLibrary: false, ...NO_FORK, summary: null };
