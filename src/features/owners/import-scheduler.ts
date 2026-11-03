// The resume of owner imports (T7.23, FR-19, PRD 3.4, 3.8, R28). The work lives in IndexedDB (the
// pending stars of this device's batches) and storage.local (the undos under way), so a stopped
// service worker loses nothing: while any is left, the `import:resume` alarm wakes the worker
// every minute, or at the bucket's next slot, and `runPending` goes on with it (stars first,
// oldest batch first, then the undos). One run at a time, across contexts: a run that finds the
// lock (`owner-import`, else a lease under `import.lock`) taken leaves the work to the holder.
// The alarms may not survive a browser restart (A1), so startup and install make sure of the
// alarm; the alarm itself does the work. A confirmation or an undo `kick`s a run at once.
import { browser } from 'wxt/browser';
import { storedCanWriteStars } from '@/features/corpus/sync-account';
import type { AlarmsApi } from '@/features/corpus/sync-alarms';
import { storedWriteClient } from '@/features/corpus/sync-clients';
import { createSyncLock, type SyncLock } from '@/features/corpus/sync-lock';
import type { GitHubClient } from '@/features/github-api/http-client';
import { getWriteThrottle, type WriteThrottle } from '@/features/github-api/write-throttle';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { GitHubRepoFields } from '@/shared/db/types';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import { systemClock, type Clock } from '@/shared/time/clock';
import {
  createImportBatchStore,
  type ImportBatchDeps,
  type ImportBatchStore,
} from './import-batch-store';
import { runBatchStars, type ImportRunDeps, type RunOutcome } from './import-runner';
import { continueUndo, undoingBatches, type MarkerStorage, type UndoDeps } from './undo-import';

export const ALARM_IMPORT_RESUME = 'import:resume';
export const IMPORT_RESUME_PERIOD_MINUTES = 1;
export const IMPORT_LOCK_NAME = 'owner-import';
export const IMPORT_LOCK_KEY = 'import.lock';

export interface ImportSchedulerDeps {
  readonly db?: RepoOrganizerDb;
  readonly storeDeps?: ImportBatchDeps;
  readonly alarms?: AlarmsApi;
  /** The write client of the stored token (no secondary retry in place); null without one. */
  readonly client?: () => Promise<GitHubClient | null>;
  /** `auth.profile.canWriteStars`. */
  readonly canWriteStars?: () => Promise<boolean>;
  readonly throttle?: WriteThrottle;
  /** `browser.storage.local` by default: the undos under way. */
  readonly storage?: MarkerStorage;
  readonly lock?: SyncLock;
  readonly clock?: Clock;
  readonly logger?: Logger;
}

export type PendingOutcome =
  | { readonly status: 'done' }
  | { readonly status: 'waiting'; readonly retryAt: number }
  /** Another run holds the lock; it does the work. */
  | { readonly status: 'busy' };

export interface ImportScheduler {
  readonly store: ImportBatchStore;
  readonly undoDeps: UndoDeps;
  readonly throttle: WriteThrottle;
  /** Runs the pending stars, then the undos under way, and keeps the alarm right. */
  readonly runPending: (known?: ReadonlyMap<number, GitHubRepoFields>) => Promise<PendingOutcome>;
  /** Starts `runPending` without waiting for it (a confirmation, an undo). */
  readonly kick: (known?: ReadonlyMap<number, GitHubRepoFields>) => void;
  /** The alarm while work is left, none otherwise. */
  readonly ensureAlarm: () => Promise<void>;
  /** Adds the onAlarm, onStartup and onInstalled listeners; call once, synchronously. */
  readonly register: () => void;
  /** Settles when the work kicked or started by browser events so far has finished. */
  readonly idle: () => Promise<void>;
}

interface Context {
  readonly store: ImportBatchStore;
  readonly runDeps: ImportRunDeps;
  readonly undoDeps: UndoDeps;
  readonly alarms: AlarmsApi;
  readonly lock: SyncLock;
  readonly log: Logger;
}

function contextOf(deps: ImportSchedulerDeps): Context {
  const db = deps.db ?? getDb();
  const clock = deps.clock ?? systemClock;
  const log = deps.logger ?? sharedLogger;
  const storeDeps = deps.storeDeps ?? {};
  const store = createImportBatchStore(db, { clock, logger: log, ...storeDeps });
  const storage = deps.storage ?? browser.storage.local;
  const client = deps.client ?? storedWriteClient;
  const throttle = deps.throttle ?? getWriteThrottle();
  const canWriteStars = deps.canWriteStars ?? storedCanWriteStars;
  const lock =
    deps.lock ?? createSyncLock({ name: IMPORT_LOCK_NAME, key: IMPORT_LOCK_KEY, storage, clock });
  return {
    store,
    runDeps: { store, client, canWriteStars, throttle, clock, logger: log },
    undoDeps: { db, storeDeps, store, client, throttle, clock, storage, logger: log },
    alarms: deps.alarms ?? browser.alarms,
    lock,
    log,
  };
}

async function hasWork(ctx: Context): Promise<boolean> {
  const undoing = await undoingBatches(ctx.undoDeps.storage);
  return undoing.length > 0 || (await ctx.store.withPending()).length > 0;
}

async function ensureAlarm(ctx: Context): Promise<void> {
  if (!(await hasWork(ctx))) {
    await ctx.alarms.clear(ALARM_IMPORT_RESUME);
    return;
  }
  const existing = await ctx.alarms.get(ALARM_IMPORT_RESUME);
  if (existing?.periodInMinutes !== IMPORT_RESUME_PERIOD_MINUTES) {
    await ctx.alarms.create(ALARM_IMPORT_RESUME, {
      delayInMinutes: IMPORT_RESUME_PERIOD_MINUTES,
      periodInMinutes: IMPORT_RESUME_PERIOD_MINUTES,
    });
  }
}

/** The stars of every pending batch of this device, also the ones confirmed during the run. */
async function runStars(
  ctx: Context,
  known: ReadonlyMap<number, GitHubRepoFields>,
): Promise<RunOutcome> {
  let ran: ReadonlySet<string> = new Set();
  for (;;) {
    const next = (await ctx.store.withPending()).find((batch) => !ran.has(batch.id));
    if (next === undefined) {
      return { status: 'done' };
    }
    ran = new Set([...ran, next.id]);
    const outcome = await runBatchStars(ctx.runDeps, next, known);
    if (outcome.status === 'waiting') {
      return outcome;
    }
  }
}

async function runUndos(ctx: Context): Promise<RunOutcome> {
  for (const id of await undoingBatches(ctx.undoDeps.storage)) {
    const batch = await ctx.store.get(id);
    const outcome =
      batch === null ? { status: 'done' as const } : await continueUndo(ctx.undoDeps, batch);
    if (outcome.status === 'waiting') {
      return outcome;
    }
  }
  return { status: 'done' };
}

async function runLocked(
  ctx: Context,
  known: ReadonlyMap<number, GitHubRepoFields>,
): Promise<PendingOutcome> {
  const stars = await runStars(ctx, known);
  const outcome = stars.status === 'waiting' ? stars : await runUndos(ctx);
  if (outcome.status === 'waiting') {
    await ctx.alarms.create(ALARM_IMPORT_RESUME, {
      when: outcome.retryAt,
      periodInMinutes: IMPORT_RESUME_PERIOD_MINUTES,
    });
    return outcome;
  }
  await ensureAlarm(ctx);
  return { status: 'done' };
}

async function runPending(
  ctx: Context,
  known: ReadonlyMap<number, GitHubRepoFields>,
): Promise<PendingOutcome> {
  const outcome = await ctx.lock.runExclusive(() => runLocked(ctx, known));
  return outcome.acquired ? outcome.value : { status: 'busy' };
}

/** Keeps the work of kicks and browser events, so tests (and `idle`) can wait for it. */
function tracker(log: Logger) {
  let pending: Promise<void> = Promise.resolve();
  return {
    track: (work: Promise<unknown>): void => {
      const settled = work.then(
        () => undefined,
        () => {
          log.error('An owner import task failed.');
        },
      );
      pending = Promise.all([pending, settled]).then(() => undefined);
    },
    idle: () => pending,
  };
}

export function createImportScheduler(deps: ImportSchedulerDeps = {}): ImportScheduler {
  const ctx = contextOf(deps);
  const events = tracker(ctx.log);
  const run = (known: ReadonlyMap<number, GitHubRepoFields> = new Map()) => runPending(ctx, known);
  return {
    store: ctx.store,
    undoDeps: ctx.undoDeps,
    throttle: ctx.runDeps.throttle,
    runPending: run,
    kick: (known) => {
      events.track(run(known));
    },
    ensureAlarm: () => ensureAlarm(ctx),
    register: () => {
      browser.alarms.onAlarm.addListener((alarm) => {
        if (alarm.name === ALARM_IMPORT_RESUME) {
          events.track(run());
        }
      });
      browser.runtime.onStartup.addListener(() => {
        events.track(ensureAlarm(ctx));
      });
      browser.runtime.onInstalled.addListener(() => {
        events.track(ensureAlarm(ctx));
      });
    },
    idle: () => events.idle(),
  };
}
