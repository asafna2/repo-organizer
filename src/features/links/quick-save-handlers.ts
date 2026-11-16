// Try-out 2026-11-12, code review M3, L4 (D58): the background side of the popup's quick save.
// Chrome closes the popup as soon as it loses the focus, so a save run in its document could stop
// half way: nothing saved, a save with no row, or no dashboard. The background outlives the popup.
// It answers a page of the extension only (the protocol) and a name the popup offers (the
// detection rules again), saves (quick-save.ts), checks that the row is there (L4: the details
// open on a row only), and opens the dashboard at the repository's details itself, once: the same
// save asked twice at once runs once. A few saves a minute at most. The answer is typed with its
// parameters, so the popup, while it is open, can say why and point to the token settings. The
// limit and the runs live in the worker's memory only: a restarted worker starts them over.
import { storedGraphQLClient } from '@/features/saved/saved-handlers';
import type { SaveByNameDeps } from '@/features/saved/save-by-name';
import { createSavedStore } from '@/features/saved/saved-store';
import type { GraphQLClient } from '@/features/github-api/graphql-client';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { UserStoreDeps } from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import type { MessageDefinitions } from '@/shared/messaging/protocol';
import type { QuickSaveAnswer, QuickSaveFailure } from '@/shared/messaging/protocol-library';
import type { MessageHandlers } from '@/shared/messaging/router';
import { openDashboard, type DashboardRoute } from '@/shared/navigation/open-dashboard';
import { ok } from '@/shared/result';
import { systemClock, type Clock } from '@/shared/time/clock';
import { quickSaveNameSchema, quickSaveRepo, savedRouteOf } from './quick-save';

/** At most `max` quick saves in any `windowMs`. */
export const QUICK_SAVE_LIMIT = { max: 6, windowMs: 60_000 } as const;

export interface QuickSaveHandlerDeps {
  /** The shared database by default. */
  readonly db?: RepoOrganizerDb;
  readonly storeDeps?: UserStoreDeps;
  /** The GraphQL client of the stored token, or null when none is stored. */
  readonly graphql?: () => Promise<GraphQLClient | null>;
  /** Brings the dashboard to a route (`openDashboard` by default). */
  readonly openDashboard?: (route: DashboardRoute) => Promise<void>;
  readonly clock?: Clock;
}

interface QuickSaveEnv {
  readonly db: RepoOrganizerDb;
  readonly save: SaveByNameDeps;
  readonly open: (route: DashboardRoute) => Promise<void>;
}

function failed(failure: QuickSaveFailure): QuickSaveAnswer {
  return { status: 'failed', failure };
}

function other(messageKey: MessageKey): QuickSaveAnswer {
  return failed({ kind: 'other', messageKey });
}

function hasRow(db: RepoOrganizerDb, repoId: number): Promise<boolean> {
  return db.repos.get(repoId).then(
    (row) => row !== undefined,
    () => false,
  );
}

/** Saves, checks the row, then opens the details with the "just saved" mark. */
async function runQuickSave(env: QuickSaveEnv, fullName: string): Promise<QuickSaveAnswer> {
  const saved = await quickSaveRepo(env.save, fullName);
  if (!saved.success) {
    return failed(saved.error);
  }
  if (!(await hasRow(env.db, saved.data.repoId))) {
    return other('saved.add.notListed');
  }
  await env.open(savedRouteOf(saved.data));
  return { status: saved.data.kind, repoId: saved.data.repoId, fullName: saved.data.fullName };
}

/** True for at most `max` takes in any `windowMs`; a refused take does not count. */
function recentLimit(max: number, windowMs: number, clock: Clock): () => boolean {
  let recent: readonly number[] = [];
  return () => {
    const now = clock.now();
    const kept = recent.filter((at) => now - at < windowMs);
    const allowed = kept.length < max;
    recent = allowed ? [...kept, now] : kept;
    return allowed;
  };
}

/** One run per key at a time: an ask while that key runs gets the same answer. */
function oncePerKey<T>(): (key: string, run: () => Promise<T>) => Promise<T> {
  let running: ReadonlyMap<string, Promise<T>> = new Map();
  return (key, run) => {
    const known = running.get(key);
    if (known !== undefined) {
      return known;
    }
    const promise = run().finally(() => {
      running = new Map([...running].filter(([each]) => each !== key));
    });
    running = new Map([...running, [key, promise]]);
    return promise;
  };
}

export function createQuickSaveHandlers(
  deps: QuickSaveHandlerDeps = {},
): MessageHandlers<MessageDefinitions> {
  const db = deps.db ?? getDb();
  const env: QuickSaveEnv = {
    db,
    save: {
      stores: { db, saved: createSavedStore(db, deps.storeDeps ?? {}) },
      graphql: deps.graphql ?? storedGraphQLClient,
    },
    open: deps.openDashboard ?? ((route) => openDashboard(route)),
  };
  const take = recentLimit(
    QUICK_SAVE_LIMIT.max,
    QUICK_SAVE_LIMIT.windowMs,
    deps.clock ?? systemClock,
  );
  const once = oncePerKey<QuickSaveAnswer>();
  return {
    'saved/quickSave': async ({ fullName }) => {
      const name = quickSaveNameSchema.safeParse(fullName);
      if (!name.success) {
        return ok(other('errors.saved.notRepoName'));
      }
      const run = (): Promise<QuickSaveAnswer> =>
        take() ? runQuickSave(env, name.data) : Promise.resolve(other('errors.saved.tooFast'));
      return ok(await once(name.data.toLowerCase(), run));
    },
  };
}
