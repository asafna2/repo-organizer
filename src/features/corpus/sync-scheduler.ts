// The sync scheduler (PRD 3.5, D16, deviation 3 of section 4). Alarms: `sync:incremental` every
// 6 hours, `sync:full` once a day, and `sync:resume` every minute while a full run is unfinished
// (it continues from the checkpoint when the service worker was stopped). `ensureAlarms` runs on
// onInstalled and onStartup, since alarms may not survive a restart (A1); a browser start also
// runs a full sync when the last one is 12 hours old. Every sync runs under the sync lock with a
// client built from the stored token: without a token nothing is requested. After a 401,
// scheduled syncs wait until the user starts one (a new token, or "Sync now").
import { browser } from 'wxt/browser';
import { createTokenStore } from '@/features/auth/token-store';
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
import { createSyncLock, type LockLease, type SyncLock } from './sync-lock';
import { createProgressReporter, type ProgressReporter, type SyncProgress } from './sync-progress';
import { createSyncStateStore, type SyncStateStore } from './sync-state-store';

export const ALARM_INCREMENTAL = 'sync:incremental';
export const ALARM_FULL = 'sync:full';
export const ALARM_RESUME = 'sync:resume';
export const INCREMENTAL_PERIOD_MINUTES = 6 * 60;
export const FULL_PERIOD_MINUTES = 24 * 60;
export const RESUME_PERIOD_MINUTES = 1;
/** D16: a browser start runs a full sync when the last one is at least this old. */
export const STARTUP_FULL_AFTER_MS = 12 * 60 * 60_000;

export interface AlarmInfo {
  readonly name: string;
  readonly scheduledTime: number;
  readonly periodInMinutes?: number;
}

/** The part of `browser.alarms` the scheduler uses. */
export interface AlarmsApi {
  readonly create: (
    name: string,
    info: { delayInMinutes?: number; periodInMinutes?: number; when?: number },
  ) => Promise<void>;
  readonly get: (name: string) => Promise<AlarmInfo | undefined>;
  readonly clear: (name: string) => Promise<boolean>;
}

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
  /** Cancels the sync of this context at its next page; false when none runs. */
  readonly cancel: () => boolean;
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

interface Context {
  readonly db: RepoOrganizerDb;
  readonly alarms: AlarmsApi;
  readonly getClient: () => Promise<GitHubClient | null>;
  readonly lock: SyncLock;
  readonly clock: Clock;
  readonly log: Logger;
  readonly progress: ProgressReporter;
  readonly newRunId: (() => string) | null;
  readonly states: SyncStateStore;
}

function toContext(deps: SchedulerDeps): Context {
  const db = deps.db ?? getDb();
  const log = deps.logger ?? sharedLogger;
  return {
    db,
    alarms: deps.alarms ?? browser.alarms,
    getClient: deps.getClient ?? storedTokenClient,
    lock: deps.lock ?? createSyncLock(),
    clock: deps.clock ?? systemClock,
    log,
    progress: deps.progress ?? createProgressReporter(browser.storage.local, log),
    newRunId: deps.newRunId ?? null,
    states: createSyncStateStore(db, log),
  };
}

function isAuthBlocked(states: readonly SyncState[]): boolean {
  return states.some((state) => state.lastError?.code === 'auth');
}

function runKind(kind: SyncKind, deps: CorpusSyncDeps): Promise<CorpusSyncResult> {
  if (kind === 'full') {
    return runFullSync(deps);
  }
  return kind === 'incremental' ? runIncrementalSync(deps) : resumeSync(deps);
}

async function ensurePeriodic(alarms: AlarmsApi, name: string, minutes: number): Promise<void> {
  const existing = await alarms.get(name);
  if (existing?.periodInMinutes !== minutes) {
    await alarms.create(name, { delayInMinutes: minutes, periodInMinutes: minutes });
  }
}

async function ensureAlarms(ctx: Context): Promise<void> {
  await ensurePeriodic(ctx.alarms, ALARM_INCREMENTAL, INCREMENTAL_PERIOD_MINUTES);
  await ensurePeriodic(ctx.alarms, ALARM_FULL, FULL_PERIOD_MINUTES);
  const states = await ctx.states.loadMany(CORPUS_SOURCES);
  if (states.some(isUnfinished) && !isAuthBlocked(states)) {
    await ensurePeriodic(ctx.alarms, ALARM_RESUME, RESUME_PERIOD_MINUTES);
  } else {
    await ctx.alarms.clear(ALARM_RESUME);
  }
}

/** After a run: resume at the retry time while a full run is unfinished, else no resume alarm. */
async function scheduleResume(ctx: Context, result: CorpusSyncResult): Promise<void> {
  const states = await ctx.states.loadMany(CORPUS_SOURCES);
  if (result.status === 'failed' && result.retryAt !== null && states.some(isUnfinished)) {
    await ctx.alarms.create(ALARM_RESUME, {
      when: result.retryAt,
      periodInMinutes: RESUME_PERIOD_MINUTES,
    });
  } else {
    await ctx.alarms.clear(ALARM_RESUME);
  }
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
  const result = await runKind(kind, {
    ...{ db: ctx.db, client, clock: ctx.clock, logger: ctx.log, signal, onPage },
    ...(ctx.newRunId === null ? {} : { newRunId: ctx.newRunId }),
  });
  await scheduleResume(ctx, result);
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

async function runScheduled(rt: Runtime, kind: SyncKind): Promise<void> {
  const outcome = await start(rt, kind, true);
  if (outcome.status === 'started') {
    await outcome.done;
  }
}

async function handleAlarm(rt: Runtime, alarm: { readonly name: string }): Promise<void> {
  if (alarm.name === ALARM_INCREMENTAL || alarm.name === ALARM_FULL) {
    await runScheduled(rt, alarm.name === ALARM_FULL ? 'full' : 'incremental');
    return;
  }
  if (alarm.name !== ALARM_RESUME) {
    return;
  }
  if ((await rt.ctx.states.loadMany(CORPUS_SOURCES)).some(isUnfinished)) {
    await runScheduled(rt, 'resume');
  } else {
    await rt.ctx.alarms.clear(ALARM_RESUME);
  }
}

async function handleStartup(rt: Runtime): Promise<void> {
  await ensureAlarms(rt.ctx);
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
    ensureAlarms: () => ensureAlarms(rt.ctx),
    start: (kind) => start(rt, kind, false),
    cancel: () => {
      const controller = rt.active.get();
      controller?.abort();
      return controller !== null;
    },
    isRunning: () => rt.active.get() !== null,
    status: async () => ({
      running: rt.active.get() !== null,
      starred: await rt.ctx.states.load('starred'),
      owned: await rt.ctx.states.load('owned'),
    }),
    register: () => {
      browser.runtime.onInstalled.addListener(() => {
        events.track(ensureAlarms(rt.ctx));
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
