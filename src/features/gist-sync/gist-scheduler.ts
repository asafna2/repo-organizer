// T8.07 (PRD 3.7): when Gist sync runs, in the background. Three triggers, all only while the user
// has the sync on (off means no alarm and no request):
// - 30 seconds after the last local change: every change of user data (gist-watch.ts) moves the
//   one-shot `gist:debounce` alarm on, and the alarm runs a sync only when an edit was made since
//   the last one (`meta.lastStamp` after `syncedStamp`), so the sync's own writes start nothing;
// - every hour: the periodic `gist:hourly` alarm;
// - when the browser starts (onStartup), which also makes sure of the alarm (A1: alarms may not
//   survive a restart; onInstalled does the same).
// One run at a time across contexts (the `gist-sync` lock, like the corpus sync's); a run that
// finds it taken answers `busy`. After every run the alarms follow the state: a run that turned
// the sync off clears them. A run, an enable or a restore of the backup gist (review F1) that
// synced sets the synced-once marker (D62). Review F3: after GitHub refused the token, the alarms,
// the browser start and the debounce run nothing until a token is saved (every save sets the
// profile's verifiedAt), so the refused token is not sent again; "Sync now" always runs. Review
// round 2 L4: a "Sync now" that finds a run under way (the resume after a token save, while a run
// with the old token goes on) answers `busy` and runs once that run is over; the alarms' runs
// queue nothing.
import { browser } from 'wxt/browser';
import { z } from 'zod';
import { AUTH_PROFILE_KEY } from '@/features/auth/auth-keys';
import type { AlarmsApi } from '@/features/corpus/sync-alarms';
import { createSyncLock, type SyncLock } from '@/features/corpus/sync-lock';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import { metaEntrySchema } from '@/shared/db/schema';
import { logger as sharedLogger, type Logger } from '@/shared/logger';
import { systemClock, type Clock } from '@/shared/time/clock';
import { storedGistSync } from './gist-clients';
import { loadGistState } from './gist-state-store';
import { enableGistSync, restoreFromGist, type RestoreOutcome } from './gist-enable';
import { disableGistSync, runGistSync, type GistSyncOutcome } from './gist-sync';
import { ALARM_GIST_DEBOUNCE, armGistDebounce } from './gist-debounce';
import { watchUserData } from './gist-watch';
import { markSyncedOnce, type FlagStorage } from './synced-once';

export { ALARM_GIST_DEBOUNCE, GIST_DEBOUNCE_MS } from './gist-debounce';

export const ALARM_GIST_HOURLY = 'gist:hourly';
export const GIST_HOURLY_MINUTES = 60;
export const GIST_LOCK_NAME = 'gist-sync';
export const GIST_LOCK_KEY = 'gist.lock';

export type ScheduledOutcome = GistSyncOutcome | { readonly status: 'busy' };
export type ScheduledRestore = RestoreOutcome | { readonly status: 'busy' };

export interface GistSchedulerDeps {
  readonly db?: RepoOrganizerDb;
  readonly alarms?: AlarmsApi;
  readonly lock?: SyncLock;
  /** One sync run (gist-sync.ts) with the stored token. */
  readonly sync?: () => Promise<GistSyncOutcome>;
  /** The live check of the enable button (gist-enable.ts) with the stored token. */
  readonly enable?: () => Promise<GistSyncOutcome>;
  /** The restore of the backup gist (gist-enable.ts) with the stored token. */
  readonly restore?: () => Promise<RestoreOutcome>;
  /** Calls back on every change of user data, from any context; returns a stop function. */
  readonly watch?: (onChange: () => void) => () => void;
  readonly clock?: Clock;
  readonly logger?: Logger;
  /** Where the synced-once marker goes; `browser.storage.local` by default. */
  readonly storage?: FlagStorage;
}

export interface GistScheduler {
  /**
   * A sync now, unless one is running (`busy`: this one then runs once that run is over) or the
   * sync is off (`off`, nothing requested).
   */
  readonly runNow: () => Promise<ScheduledOutcome>;
  /** The live check of the enable button, under the lock; then the alarms follow the state. */
  readonly enable: () => Promise<ScheduledOutcome>;
  /** The restore of the backup gist, under the lock; then the alarms follow the state. */
  readonly restore: () => Promise<ScheduledRestore>;
  /** Turns the sync off and clears its alarms. */
  readonly disable: () => Promise<void>;
  /** Runs `task` under the sync lock (delete the gist); null when a run holds the lock. */
  readonly exclusive: <T>(task: () => Promise<T>) => Promise<T | null>;
  /** Moves the debounce alarm to 30 seconds from now, while the sync is on. */
  readonly notifyChange: () => Promise<void>;
  /** The hourly alarm while the sync is on; no alarm while it is off. */
  readonly ensureAlarms: () => Promise<void>;
  /** Adds the alarm, startup, install and change listeners; call once, synchronously. */
  readonly register: () => void;
  /** Settles when the work that events started so far has finished. */
  readonly idle: () => Promise<void>;
}

/** One "Sync now" asked for while a run held the lock (review round 2 L4). */
interface FollowUp {
  readonly ask: () => void;
  /** Whether one was asked for since the last take. */
  readonly take: () => boolean;
}

function followUp(): FollowUp {
  let asked = false;
  return {
    ask: () => {
      asked = true;
    },
    take: () => {
      const was = asked;
      asked = false;
      return was;
    },
  };
}

interface Tracker {
  readonly track: (work: Promise<unknown>) => void;
  readonly idle: () => Promise<void>;
}

interface RunOptions {
  /** "Sync now": refused while a run holds the lock, it follows that run once. */
  readonly follows?: boolean;
}

interface Context {
  readonly db: RepoOrganizerDb;
  readonly alarms: AlarmsApi;
  readonly lock: SyncLock;
  readonly sync: () => Promise<GistSyncOutcome>;
  readonly enable: () => Promise<GistSyncOutcome>;
  readonly restore: () => Promise<RestoreOutcome>;
  readonly clock: Clock;
  readonly log: Logger;
  readonly storage: FlagStorage;
  readonly events: Tracker;
  readonly followUp: FollowUp;
}

async function ensureAlarms(ctx: Context): Promise<void> {
  const state = await loadGistState(ctx.db);
  if (!state.enabled) {
    await ctx.alarms.clear(ALARM_GIST_HOURLY);
    await ctx.alarms.clear(ALARM_GIST_DEBOUNCE);
    return;
  }
  const existing = await ctx.alarms.get(ALARM_GIST_HOURLY);
  if (existing?.periodInMinutes !== GIST_HOURLY_MINUTES) {
    await ctx.alarms.create(ALARM_GIST_HOURLY, {
      delayInMinutes: GIST_HOURLY_MINUTES,
      periodInMinutes: GIST_HOURLY_MINUTES,
    });
  }
}

/** Starts the "Sync now" that was refused while the run that just ended held the lock. */
function followAsked(ctx: Context): void {
  if (ctx.followUp.take()) {
    ctx.events.track(runNow(ctx, { follows: true }));
  }
}

/** Under the lock, then the alarms follow the state; a success sets the synced-once marker. */
async function scheduled<T extends { readonly status: string }>(
  ctx: Context,
  run: () => Promise<T>,
  options: RunOptions = {},
): Promise<T | { readonly status: 'busy' }> {
  const outcome = await ctx.lock.runExclusive(run);
  if (!outcome.acquired && options.follows === true) {
    // At once, before anything else is awaited, so the run that holds the lock still sees it.
    ctx.followUp.ask();
  }
  await ensureAlarms(ctx);
  if (!outcome.acquired) {
    return { status: 'busy' };
  }
  if (outcome.value.status === 'synced') {
    await markSyncedOnce(ctx.storage, ctx.log);
  }
  followAsked(ctx);
  return outcome.value;
}

async function runNow(ctx: Context, options: RunOptions = {}): Promise<ScheduledOutcome> {
  if (!(await loadGistState(ctx.db)).enabled) {
    return { status: 'off' };
  }
  return scheduled(ctx, ctx.sync, options);
}

/** Only the time of the stored profile's last token save (token-schema.ts has the record). */
const savedProfileSchema = z.object({ verifiedAt: z.iso.datetime() });

/**
 * GitHub refused the token and none was saved since: the runs of their own wait (review F3). A
 * save time later than now (review round 2 L6: the clock ran ahead at the save) tells nothing, so
 * they wait for it too; "Sync now", and the resume after a token save, still run.
 */
async function waitsForToken(ctx: Context): Promise<boolean> {
  const { lastError } = await loadGistState(ctx.db);
  if (lastError?.code !== 'token') {
    return false;
  }
  try {
    const stored = await ctx.storage.get([AUTH_PROFILE_KEY]);
    const profile = savedProfileSchema.safeParse(stored[AUTH_PROFILE_KEY]);
    if (!profile.success) {
      return true;
    }
    const saved = Date.parse(profile.data.verifiedAt);
    return !(saved <= ctx.clock.now() && saved > Date.parse(lastError.at));
  } catch {
    return true;
  }
}

/** A run of the hourly alarm or of the browser start. */
async function runOnItsOwn(ctx: Context): Promise<void> {
  if (!(await waitsForToken(ctx))) {
    await runNow(ctx);
  }
}

function enable(ctx: Context): Promise<ScheduledOutcome> {
  return scheduled(ctx, ctx.enable);
}

/** Any task under the sync lock, then the alarms follow the state; null when a run holds it. */
async function exclusive<T>(ctx: Context, task: () => Promise<T>): Promise<T | null> {
  const outcome = await ctx.lock.runExclusive(task);
  await ensureAlarms(ctx);
  if (!outcome.acquired) {
    return null;
  }
  followAsked(ctx);
  return outcome.value;
}

async function disable(ctx: Context): Promise<void> {
  await disableGistSync(ctx.db);
  await ensureAlarms(ctx);
}

function notifyChange(ctx: Context): Promise<void> {
  return armGistDebounce({ db: ctx.db, alarms: ctx.alarms, clock: ctx.clock });
}
/** Whether a stamp was given after the last sync: an edit of the user to send. */
async function hasLocalEdits(ctx: Context): Promise<boolean> {
  const state = await loadGistState(ctx.db);
  const stored = metaEntrySchema.safeParse(await ctx.db.meta.get('lastStamp'));
  const last = stored.success && stored.data.key === 'lastStamp' ? stored.data.value : null;
  return (
    last !== null &&
    (state.syncedStamp === null || Date.parse(last) > Date.parse(state.syncedStamp))
  );
}

async function onDebounce(ctx: Context): Promise<void> {
  if ((await hasLocalEdits(ctx)) && !(await waitsForToken(ctx))) {
    const outcome = await runNow(ctx);
    if (outcome.status === 'busy') {
      // Code review M3: a run is under way; the edit goes with the next one.
      await notifyChange(ctx);
    }
  }
}

function tracker(log: Logger): Tracker {
  let pending: Promise<void> = Promise.resolve();
  return {
    track: (work: Promise<unknown>): void => {
      const settled = work.then(
        () => undefined,
        () => {
          log.error('A Gist sync task failed.');
        },
      );
      pending = Promise.all([pending, settled]).then(() => undefined);
    },
    idle: () => pending,
  };
}

function contextOf(deps: GistSchedulerDeps): Context {
  const clock = deps.clock ?? systemClock;
  const log = deps.logger ?? sharedLogger;
  return {
    db: deps.db ?? getDb(),
    alarms: deps.alarms ?? browser.alarms,
    lock:
      deps.lock ??
      createSyncLock({
        name: GIST_LOCK_NAME,
        key: GIST_LOCK_KEY,
        storage: browser.storage.local,
        clock,
      }),
    sync: deps.sync ?? (() => storedGistSync(runGistSync)),
    enable: deps.enable ?? (() => storedGistSync(enableGistSync)),
    restore: deps.restore ?? (() => storedGistSync(restoreFromGist)),
    clock,
    log,
    storage: deps.storage ?? browser.storage.local,
    events: tracker(log),
    followUp: followUp(),
  };
}

export function createGistScheduler(deps: GistSchedulerDeps = {}): GistScheduler {
  const ctx = contextOf(deps);
  const { events } = ctx;
  const watch = deps.watch ?? watchUserData;
  return {
    runNow: () => runNow(ctx, { follows: true }),
    enable: () => enable(ctx),
    restore: () => scheduled(ctx, ctx.restore),
    disable: () => disable(ctx),
    exclusive: (task) => exclusive(ctx, task),
    notifyChange: () => notifyChange(ctx),
    ensureAlarms: () => ensureAlarms(ctx),
    register: () => {
      browser.alarms.onAlarm.addListener((alarm) => {
        if (alarm.name === ALARM_GIST_HOURLY) {
          events.track(runOnItsOwn(ctx));
        } else if (alarm.name === ALARM_GIST_DEBOUNCE) {
          events.track(onDebounce(ctx));
        }
      });
      browser.runtime.onStartup.addListener(() => {
        events.track(runOnItsOwn(ctx));
      });
      browser.runtime.onInstalled.addListener(() => {
        events.track(ensureAlarms(ctx));
      });
      watch(() => {
        events.track(notifyChange(ctx));
      });
    },
    idle: () => events.idle(),
  };
}
