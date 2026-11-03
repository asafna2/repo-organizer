// The sync scheduler (PRD 3.5, D16, deviation 3 of section 4). Alarms: `sync:incremental` every
// 6 hours, `sync:full` once a day, and `sync:resume` every minute while a full run is unfinished
// (it continues from the checkpoint when the service worker was stopped). `ensureAlarms` runs on
// onInstalled and onStartup, since alarms may not survive a restart (A1); a browser start also
// runs a full sync when the last one is 12 hours old. Every sync runs under the sync lock with a
// client built from the stored token: without a token nothing is requested. A GraphQL client on
// the same API base, for the saved repository refresh of a full sync (T3.24), comes from the same
// token. After a 401, scheduled syncs wait until the user starts one (a new token, "Sync now").
import { browser } from 'wxt/browser';
import { createTokenStore } from '@/features/auth/token-store';
import { createGraphQLClient, type GraphQLClient } from '@/features/github-api/graphql-client';
import { createGitHubClient, type GitHubClient } from '@/features/github-api/http-client';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { SyncState } from '@/shared/db/types';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import { systemClock, type Clock } from '@/shared/time/clock';
import {
  CORPUS_SOURCES,
  isUnfinished,
  resumeSync,
  runFullSync,
  runIncrementalSync,
  type CorpusSyncDeps,
  type CorpusSyncResult,
  type PageProgress,
} from './corpus-sync';
import {
  ALARM_FULL,
  ALARM_FULL_RETRY,
  ALARM_INCREMENTAL,
  ALARM_RESUME,
  FULL_RETRY_DELAY_MS,
  RESUME_PERIOD_MINUTES,
  ensureAlarms,
  ensurePeriodic,
  isAuthBlocked,
  scheduleResume,
  type AlarmsApi,
} from './sync-alarms';
import { adoptAccount, storedProfileLogin } from './sync-account';
import { abandonUnfinished, settleLeftovers } from './sync-cancel';
import { createSyncLock, type LockLease, type SyncLock } from './sync-lock';
import { createProgressReporter, type ProgressReporter, type SyncProgress } from './sync-progress';
import { createSyncStateStore, type SyncStateStore } from './sync-state-store';

export {
  ALARM_FULL,
  ALARM_FULL_RETRY,
  ALARM_INCREMENTAL,
  ALARM_RESUME,
  FULL_PERIOD_MINUTES,
  INCREMENTAL_PERIOD_MINUTES,
  RESUME_PERIOD_MINUTES,
} from './sync-alarms';
export type { AlarmInfo, AlarmsApi } from './sync-alarms';

/** D16: a browser start runs a full sync when the last one is at least this old. */
export const STARTUP_FULL_AFTER_MS = 12 * 60 * 60_000;

export interface SchedulerDeps {
  readonly db?: RepoOrganizerDb;
  readonly alarms?: AlarmsApi;
  /** A client with the stored token, or null when none is stored. */
  readonly getClient?: () => Promise<GitHubClient | null>;
  readonly lock?: SyncLock;
  readonly clock?: Clock;
  readonly logger?: Logger;
  readonly progress?: ProgressReporter;
  readonly newRunId?: () => string;
  /** The login of the verified profile; the stored `auth.profile` by default (review L9). */
  readonly getLogin?: () => Promise<string | null>;
  /** The client of the saved refresh, on the REST client's base (storedTokenGraphQLClient). */
  readonly getGraphQLClient?: (rest: GitHubClient) => Promise<GraphQLClient | null>;
}

/** `resume` continues unfinished full runs only. */
export type SyncKind = 'full' | 'incremental' | 'resume';

export type StartOutcome =
  /** The lock is taken and the sync runs; `done` settles with its result and never rejects. */
  | { readonly status: 'started'; readonly done: Promise<CorpusSyncResult> }
  /** Another sync holds the lock. */
  | { readonly status: 'busy' }
  /** No token is stored: nothing was requested. */
  | { readonly status: 'no-token' }
  /** A scheduled sync after a 401: it waits for the user. */
  | { readonly status: 'blocked' };

export interface SyncStatusSnapshot {
  /** Whether this context (the background) runs a sync now. */
  readonly running: boolean;
  readonly starred: SyncState;
  readonly owned: SyncState;
}

export interface SyncScheduler {
  readonly ensureAlarms: () => Promise<void>;
  /** A sync the user asked for ("Sync now", the dashboard opening, a new token). */
  readonly start: (kind: SyncKind) => Promise<StartOutcome>;
  /**
   * Cancels the sync of this context at its next page; with no request in flight, abandons the
   * unfinished runs and their resume alarm (review M6). False when there was nothing to cancel.
   */
  readonly cancel: () => Promise<boolean>;
  readonly isRunning: () => boolean;
  readonly status: () => Promise<SyncStatusSnapshot>;
  /** Adds the onInstalled, onStartup and onAlarm listeners; call once, synchronously. */
  readonly register: () => void;
  /** Settles when the work started by browser events so far has finished. */
  readonly idle: () => Promise<void>;
}

/** A client with the token from storage.local, or null when none is stored or readable. */
export async function storedTokenClient(): Promise<GitHubClient | null> {
  const token = await createTokenStore().loadToken();
  return token.success && token.data !== null ? createGitHubClient({ token: token.data }) : null;
}

/**
 * A GraphQL client with the token from storage.local, or null without one (T3.24). It takes the
 * REST client's API base, so both clients reach the same host (security review M1).
 */
export async function storedTokenGraphQLClient(rest: GitHubClient): Promise<GraphQLClient | null> {
  const token = await createTokenStore().loadToken();
  return token.success && token.data !== null
    ? createGraphQLClient({ token: token.data, baseUrl: rest.baseUrl })
    : null;
}

interface Context {
  readonly db: RepoOrganizerDb;
  readonly alarms: AlarmsApi;
  readonly getClient: () => Promise<GitHubClient | null>;
  readonly getGraphQLClient: (rest: GitHubClient) => Promise<GraphQLClient | null>;
  readonly lock: SyncLock;
  readonly clock: Clock;
  readonly log: Logger;
  readonly progress: ProgressReporter;
  readonly newRunId: (() => string) | null;
  readonly getLogin: () => Promise<string | null>;
  readonly states: SyncStateStore;
}

function toContext(deps: SchedulerDeps): Context {
  const db = deps.db ?? getDb();
  const log = deps.logger ?? sharedLogger;
  return {
    db,
    alarms: deps.alarms ?? browser.alarms,
    getClient: deps.getClient ?? storedTokenClient,
    getGraphQLClient: deps.getGraphQLClient ?? storedTokenGraphQLClient,
    lock: deps.lock ?? createSyncLock(),
    clock: deps.clock ?? systemClock,
    log,
    progress: deps.progress ?? createProgressReporter(browser.storage.local, log),
    newRunId: deps.newRunId ?? null,
    getLogin: deps.getLogin ?? storedProfileLogin,
    states: createSyncStateStore(db, log),
  };
}

function runKind(kind: SyncKind, deps: CorpusSyncDeps): Promise<CorpusSyncResult> {
  if (kind === 'full') {
    return runFullSync(deps);
  }
  return kind === 'incremental' ? runIncrementalSync(deps) : resumeSync(deps);
}

function iso(epochMs: number): string {
  return new Date(epochMs).toISOString();
}

function finalProgress(last: SyncProgress, result: CorpusSyncResult, now: number): SyncProgress {
  return {
    ...last,
    phase: result.status === 'failed' ? 'error' : 'idle',
    updatedAt: iso(now),
    error: result.error?.messageKey ?? null,
    retryAt: result.retryAt === null ? null : iso(result.retryAt),
  };
}

/** One sync under the lock: the resume alarm, progress after every page, then the outcome. */
async function runLocked(
  ctx: Context,
  kind: SyncKind,
  client: GitHubClient,
  lease: LockLease,
  signal: AbortSignal,
): Promise<CorpusSyncResult> {
  await adoptAccount(ctx);
  const startedAt = iso(ctx.clock.now());
  let last: SyncProgress = {
    ...{ phase: 'running', kind, source: null, pages: 0, items: 0 },
    ...{ startedAt, updatedAt: startedAt, error: null, retryAt: null },
  };
  await ensurePeriodic(ctx.alarms, ALARM_RESUME, RESUME_PERIOD_MINUTES);
  await ctx.progress.report(last);
  const onPage = async (page: PageProgress): Promise<void> => {
    await lease.renew();
    const { source, pages, items } = page;
    last = { ...last, source, pages, items, updatedAt: iso(ctx.clock.now()) };
    await ctx.progress.report(last);
  };
  const graphql = await ctx.getGraphQLClient(client);
  const result = await runKind(kind, {
    ...{ db: ctx.db, client, clock: ctx.clock, logger: ctx.log, signal, onPage },
    ...(ctx.newRunId === null ? {} : { newRunId: ctx.newRunId }),
    ...(graphql === null ? {} : { graphql }),
  });
  await scheduleResume(ctx.alarms, ctx.states, result);
  await ctx.progress.report(finalProgress(last, result, ctx.clock.now()));
  return result;
}

/** One mutable value per scheduler, behind a getter and a setter. */
interface Slot<T> {
  readonly get: () => T;
  readonly set: (value: T) => void;
}

function slot<T>(initial: T): Slot<T> {
  let value = initial;
  return {
    get: () => value,
    set: (next) => {
      value = next;
    },
  };
}

interface Runtime {
  readonly ctx: Context;
  /** The cancel switch of the sync this context runs, or null. */
  readonly active: Slot<AbortController | null>;
}

function failedResult(): CorpusSyncResult {
  return {
    status: 'failed',
    outcomes: [],
    retryAt: null,
    error: { code: 'internal', messageKey: 'errors.messaging.failed' },
  };
}

async function exclusive(
  rt: Runtime,
  kind: SyncKind,
  client: GitHubClient,
  lease: LockLease,
): Promise<CorpusSyncResult> {
  const controller = new AbortController();
  rt.active.set(controller);
  try {
    return await runLocked(rt.ctx, kind, client, lease, controller.signal);
  } catch {
    rt.ctx.log.error('A sync could not finish its bookkeeping.', { kind });
    return failedResult();
  } finally {
    rt.active.set(null);
  }
}

/** Answers as soon as the lock is taken (the sync goes on) or refused. */
async function launch(rt: Runtime, kind: SyncKind, client: GitHubClient): Promise<StartOutcome> {
  let markStarted: () => void = () => undefined;
  const started = new Promise<boolean>((resolve) => {
    markStarted = () => {
      resolve(true);
    };
  });
  const done = rt.ctx.lock
    .runExclusive((lease) => {
      markStarted();
      return exclusive(rt, kind, client, lease);
    })
    .then(
      (outcome) => (outcome.acquired ? outcome.value : null),
      () => {
        rt.ctx.log.error('The sync lock could not be taken.', { kind });
        return null;
      },
    );
  const running = await Promise.race([started, done.then((result) => result !== null)]);
  if (!running) {
    return { status: 'busy' };
  }
  return { status: 'started', done: done.then((result) => result ?? failedResult()) };
}

async function start(rt: Runtime, kind: SyncKind, scheduled: boolean): Promise<StartOutcome> {
  if (scheduled && isAuthBlocked(await rt.ctx.states.loadMany(CORPUS_SOURCES))) {
    rt.ctx.log.info('Skipped a scheduled sync after GitHub rejected the token.', { kind });
    return { status: 'blocked' };
  }
  const client = await rt.ctx.getClient();
  return client === null ? { status: 'no-token' } : launch(rt, kind, client);
}

/** A scheduled sync. A full one that finds the lock taken tries again later (review M3). */
async function runScheduled(rt: Runtime, kind: SyncKind): Promise<StartOutcome['status']> {
  const outcome = await start(rt, kind, true);
  if (outcome.status === 'started') {
    await outcome.done;
  }
  if (outcome.status === 'busy' && kind === 'full') {
    await rt.ctx.alarms.create(ALARM_FULL_RETRY, {
      when: rt.ctx.clock.now() + FULL_RETRY_DELAY_MS,
    });
  }
  return outcome.status;
}

/** The retried full sync runs unless a full sync completed since it was put off. */
async function retryFull(rt: Runtime): Promise<void> {
  const { lastFullAt } = await rt.ctx.states.load('starred');
  const since = lastFullAt === null ? null : rt.ctx.clock.now() - Date.parse(lastFullAt);
  if (since === null || since > FULL_RETRY_DELAY_MS) {
    await runScheduled(rt, 'full');
  }
}

async function resumeOrClear(rt: Runtime): Promise<void> {
  const unfinished = (await rt.ctx.states.loadMany(CORPUS_SOURCES)).some(isUnfinished);
  const status = unfinished ? await runScheduled(rt, 'resume') : null;
  if (status === null) {
    await settleLeftovers(rt.ctx);
  }
  // Nothing to resume, or nothing that may run without the user: the worker stops waking up.
  if (status === null || status === 'blocked' || status === 'no-token') {
    await rt.ctx.alarms.clear(ALARM_RESUME);
  }
}

async function handleAlarm(rt: Runtime, alarm: { readonly name: string }): Promise<void> {
  if (alarm.name === ALARM_INCREMENTAL || alarm.name === ALARM_FULL) {
    await runScheduled(rt, alarm.name === ALARM_FULL ? 'full' : 'incremental');
  } else if (alarm.name === ALARM_FULL_RETRY) {
    await retryFull(rt);
  } else if (alarm.name === ALARM_RESUME) {
    await resumeOrClear(rt);
  }
}

/** Browser start or install: no run can be going on in this new worker (review L2). */
async function prepare(rt: Runtime): Promise<void> {
  await ensureAlarms(rt.ctx.alarms, rt.ctx.states);
  await settleLeftovers(rt.ctx);
}

async function handleStartup(rt: Runtime): Promise<void> {
  await prepare(rt);
  const starred = await rt.ctx.states.load('starred');
  const lastFull = starred.lastFullAt === null ? null : Date.parse(starred.lastFullAt);
  if (lastFull === null || rt.ctx.clock.now() - lastFull >= STARTUP_FULL_AFTER_MS) {
    await runScheduled(rt, 'full');
  }
}

/** Keeps the work of browser events, so tests (and `idle`) can wait for it. */
function tracker(log: Logger) {
  const pending = slot<Promise<void>>(Promise.resolve());
  return {
    track: (work: Promise<void>): void => {
      const settled = work.catch(() => {
        log.error('A scheduled sync task failed.');
      });
      pending.set(Promise.all([pending.get(), settled]).then(() => undefined));
    },
    idle: () => pending.get(),
  };
}

export function createSyncScheduler(deps: SchedulerDeps = {}): SyncScheduler {
  const rt: Runtime = { ctx: toContext(deps), active: slot<AbortController | null>(null) };
  const events = tracker(rt.ctx.log);
  return {
    ensureAlarms: () => ensureAlarms(rt.ctx.alarms, rt.ctx.states),
    start: (kind) => start(rt, kind, false),
    cancel: async () => {
      const controller = rt.active.get();
      if (controller !== null) {
        controller.abort();
        return true;
      }
      return abandonUnfinished(rt.ctx);
    },
    isRunning: () => rt.active.get() !== null,
    status: async () => ({
      running: rt.active.get() !== null,
      starred: await rt.ctx.states.load('starred'),
      owned: await rt.ctx.states.load('owned'),
    }),
    register: () => {
      browser.runtime.onInstalled.addListener(() => {
        events.track(prepare(rt));
      });
      browser.runtime.onStartup.addListener(() => {
        events.track(handleStartup(rt));
      });
      browser.alarms.onAlarm.addListener((alarm) => {
        events.track(handleAlarm(rt, alarm));
      });
    },
    idle: events.idle,
  };
}
