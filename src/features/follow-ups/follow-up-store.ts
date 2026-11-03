// The follow-up date of a repository (FR-08, T5.04): one `followUps` record per repository. `set`
// opens a follow-up (a new date clears the snooze and the last notification, so it notifies
// again), `snooze` moves it to a later time, `complete` marks it done (kept, out of the index) and
// `remove` leaves a tombstone without its reason, as the other user data stores do. The reminder
// scheduler reads the due items through the `nextFireAt` index. Marking a notification is
// bookkeeping, not an edit: it keeps the record's stamps, so in Gist sync (P8) it never wins over a
// change made on another device.
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { FollowUp, IsoDateTime } from '@/shared/db/types';
import {
  guardedWrite,
  userStoreContext,
  type UserStoreContext,
  type UserStoreDeps,
  type UserStoreError,
} from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import { err, ok, type Result } from '@/shared/result';
import { isLive, liveMeta, tombstoneMeta } from '@/shared/sync-meta/sync-meta';
import { systemClock, type Clock } from '@/shared/time/clock';
import { FOLLOW_UP_REASON_MAX, followUpRecordSchema } from './follow-up-schema';
import { completed, deleted, opened, snoozed } from './snooze';

export interface FollowUpInput {
  /** When to come back, as epoch milliseconds (due-calc.ts gives them). */
  readonly dueAt: number;
  /** Trimmed; blank means none. At most FOLLOW_UP_REASON_MAX characters. */
  readonly reason?: string | null;
}

export type FollowUpError =
  | { readonly code: 'not-found'; readonly messageKey: MessageKey }
  | { readonly code: 'not-open'; readonly messageKey: MessageKey }
  | { readonly code: 'invalid-date'; readonly messageKey: MessageKey }
  | { readonly code: 'in-the-past'; readonly messageKey: MessageKey }
  | { readonly code: 'reason-too-long'; readonly max: number; readonly messageKey: MessageKey }
  | UserStoreError;

export interface FollowUpStoreDeps extends UserStoreDeps {
  /** "Now" for the snooze check; the system clock by default. */
  readonly clock?: Clock;
}

export interface FollowUpStore {
  /** The live follow-up of a repository, open or done, or null. */
  readonly get: (repoId: number) => Promise<FollowUp | null>;
  /** The open follow-ups, by `nextFireAt` and then by repository. */
  readonly listOpen: () => Promise<readonly FollowUp[]>;
  /** Every record, tombstones included (export, Gist sync). */
  readonly findAll: () => Promise<readonly FollowUp[]>;
  readonly set: (repoId: number, input: FollowUpInput) => Promise<Result<FollowUp, FollowUpError>>;
  /** Moves an open follow-up to `until` (epoch ms), which must be in the future. */
  readonly snooze: (repoId: number, until: number) => Promise<Result<FollowUp, FollowUpError>>;
  readonly complete: (repoId: number) => Promise<Result<FollowUp, FollowUpError>>;
  /** Deletes the follow-up (a tombstone); nothing happens when there is none. */
  readonly remove: (repoId: number) => Promise<Result<void, FollowUpError>>;
  /** Open follow-ups with `nextFireAt <= now` not notified since their `nextFireAt` (PRD 3.6). */
  readonly dueForNotification: (now: number) => Promise<readonly FollowUp[]>;
  /** How many open follow-ups have `nextFireAt <= now` (the badge). */
  readonly countDue: (now: number) => Promise<number>;
  /** The nearest `nextFireAt` after `now`, in epoch ms, or null. */
  readonly nextFireAfter: (now: number) => Promise<number | null>;
  /**
   * Sets `lastNotifiedAt` of the shown follow-ups that are still open at the fire time shown,
   * keeping their stamps. One edited meanwhile keeps its mark, so its new time notifies (L2).
   */
  readonly markNotified: (
    shown: readonly ShownReminder[],
    at: number,
  ) => Promise<Result<void, FollowUpError>>;
}

/** A reminder that was shown: the repository and the fire time it was shown for. */
export interface ShownReminder {
  readonly repoId: number;
  readonly nextFireAt: IsoDateTime;
}

const NOT_FOUND: FollowUpError = { code: 'not-found', messageKey: 'errors.followUps.notFound' };
const NOT_OPEN: FollowUpError = { code: 'not-open', messageKey: 'errors.followUps.notOpen' };
const INVALID_DATE: FollowUpError = {
  code: 'invalid-date',
  messageKey: 'errors.followUps.invalidDate',
};
const IN_THE_PAST: FollowUpError = {
  code: 'in-the-past',
  messageKey: 'errors.followUps.inThePast',
};
const REASON_TOO_LONG: FollowUpError = {
  code: 'reason-too-long',
  max: FOLLOW_UP_REASON_MAX,
  messageKey: 'errors.followUps.reasonTooLong',
};

/** The last instant with a four-digit year, which ISO 8601 and Zod accept. */
const MAX_INSTANT = Date.UTC(9999, 11, 31, 23, 59, 59, 999);

/** The canonical ISO form of an epoch, or null when it is not a valid instant. */
export function instantOf(epochMs: number): IsoDateTime | null {
  return Number.isFinite(epochMs) && epochMs >= 0 && epochMs <= MAX_INSTANT
    ? new Date(epochMs).toISOString()
    : null;
}

function isOpen(record: FollowUp | undefined): record is FollowUp {
  return record !== undefined && isLive(record) && record.status === 'open';
}

function liveRecord(record: FollowUp | undefined): FollowUp | null {
  return record !== undefined && isLive(record) ? record : null;
}

function cleanReason(reason: string | null | undefined): string | null {
  const trimmed = reason?.trim() ?? '';
  return trimmed === '' ? null : trimmed;
}

function setFollowUp(
  ctx: UserStoreContext,
  repoId: number,
  input: FollowUpInput,
): Promise<Result<FollowUp, FollowUpError>> {
  const dueAt = instantOf(input.dueAt);
  const reason = cleanReason(input.reason);
  if (dueAt === null || (reason?.length ?? 0) > FOLLOW_UP_REASON_MAX) {
    return Promise.resolve(err(dueAt === null ? INVALID_DATE : REASON_TOO_LONG));
  }
  const { db } = ctx;
  return guardedWrite(ctx, 'followUps.set', (meta) =>
    db.transaction('rw', db.followUps, async () => {
      const existing = await db.followUps.get(repoId);
      const live = liveRecord(existing);
      const unchanged =
        live?.status === 'open' &&
        live.snoozedUntil === null &&
        live.dueAt === dueAt &&
        live.reason === reason;
      if (unchanged) {
        return ok(live);
      }
      const record = followUpRecordSchema.parse({
        repoId,
        ...opened(dueAt, reason),
        ...liveMeta(meta, existing),
      });
      await db.followUps.put(record);
      return ok(record);
    }),
  );
}

function snoozeFollowUp(
  ctx: UserStoreContext,
  clock: Clock,
  repoId: number,
  until: number,
): Promise<Result<FollowUp, FollowUpError>> {
  const untilIso = instantOf(until);
  if (untilIso === null || until <= clock.now()) {
    return Promise.resolve(err(untilIso === null ? INVALID_DATE : IN_THE_PAST));
  }
  const { db } = ctx;
  return guardedWrite(ctx, 'followUps.snooze', (meta) =>
    db.transaction('rw', db.followUps, async () => {
      const live = liveRecord(await db.followUps.get(repoId));
      if (live === null || live.status !== 'open') {
        return err(live === null ? NOT_FOUND : NOT_OPEN);
      }
      const record = followUpRecordSchema.parse({
        ...snoozed(live, untilIso),
        ...liveMeta(meta, live),
      });
      await db.followUps.put(record);
      return ok(record);
    }),
  );
}

function completeFollowUp(
  ctx: UserStoreContext,
  repoId: number,
): Promise<Result<FollowUp, FollowUpError>> {
  const { db } = ctx;
  return guardedWrite(ctx, 'followUps.complete', (meta) =>
    db.transaction('rw', db.followUps, async () => {
      const live = liveRecord(await db.followUps.get(repoId));
      if (live === null || live.status === 'done') {
        return live === null ? err(NOT_FOUND) : ok(live);
      }
      const record = followUpRecordSchema.parse({ ...completed(live), ...liveMeta(meta, live) });
      await db.followUps.put(record);
      return ok(record);
    }),
  );
}

function removeFollowUp(
  ctx: UserStoreContext,
  repoId: number,
): Promise<Result<void, FollowUpError>> {
  const { db } = ctx;
  return guardedWrite(ctx, 'followUps.remove', (meta) =>
    db.transaction('rw', db.followUps, async () => {
      const live = liveRecord(await db.followUps.get(repoId));
      if (live !== null) {
        const ended = { ...deleted(live), ...tombstoneMeta(meta, live) };
        await db.followUps.put(followUpRecordSchema.parse(ended));
      }
      return ok(undefined);
    }),
  );
}

function markNotified(
  ctx: UserStoreContext,
  shown: readonly ShownReminder[],
  at: number,
): Promise<Result<void, FollowUpError>> {
  const lastNotifiedAt = instantOf(at);
  if (lastNotifiedAt === null) {
    return Promise.resolve(err(INVALID_DATE));
  }
  const shownAt = new Map(shown.map((item) => [item.repoId, Date.parse(item.nextFireAt)]));
  const unchanged = (record: FollowUp) =>
    record.nextFireAt !== null && Date.parse(record.nextFireAt) === shownAt.get(record.repoId);
  const { db } = ctx;
  return guardedWrite(ctx, 'followUps.markNotified', () =>
    db.transaction('rw', db.followUps, async () => {
      const records = await db.followUps.bulkGet([...shownAt.keys()]);
      const marked = records
        .filter(isOpen)
        .filter(unchanged)
        .map((record) => followUpRecordSchema.parse({ ...record, lastNotifiedAt }));
      await db.followUps.bulkPut(marked);
      return ok(undefined);
    }),
  );
}

/**
 * Whether the item was not notified for its current fire time. A mark ahead of the clock is not
 * trusted (review M1): a check run while the clock was ahead, or an imported mark, would otherwise
 * mute the item for good. After a small step back of the clock, an item may notify once more, and
 * the new mark heals the old one; a tolerance would only bring the hole back inside it.
 */
function notNotifiedSince(record: FollowUp, now: number): boolean {
  if (record.nextFireAt === null) {
    return false;
  }
  if (record.lastNotifiedAt === null) {
    return true;
  }
  const last = Date.parse(record.lastNotifiedAt);
  return last < Date.parse(record.nextFireAt) || last > now;
}

/** Open follow-ups with `nextFireAt <= now`, in index order (time, then repository). */
async function dueBy(db: RepoOrganizerDb, now: number): Promise<readonly FollowUp[]> {
  const records = await db.followUps
    .where('nextFireAt')
    .belowOrEqual(new Date(now).toISOString())
    .toArray();
  return records.filter(
    (record) =>
      isOpen(record) && record.nextFireAt !== null && Date.parse(record.nextFireAt) <= now,
  );
}

async function nextFireAfter(db: RepoOrganizerDb, now: number): Promise<number | null> {
  const next = await db.followUps
    .where('nextFireAt')
    .above(new Date(now).toISOString())
    .filter(isOpen)
    .first();
  return next?.nextFireAt == null ? null : Date.parse(next.nextFireAt);
}

export function createFollowUpStore(
  db: RepoOrganizerDb,
  deps: FollowUpStoreDeps = {},
): FollowUpStore {
  const ctx = userStoreContext(db, deps);
  const clock = deps.clock ?? systemClock;
  return {
    get: async (repoId) => liveRecord(await db.followUps.get(repoId)),
    listOpen: () => db.followUps.orderBy('nextFireAt').filter(isOpen).toArray(),
    findAll: () => db.followUps.toArray(),
    set: (repoId, input) => setFollowUp(ctx, repoId, input),
    snooze: (repoId, until) => snoozeFollowUp(ctx, clock, repoId, until),
    complete: (repoId) => completeFollowUp(ctx, repoId),
    remove: (repoId) => removeFollowUp(ctx, repoId),
    dueForNotification: async (now) =>
      (await dueBy(db, now)).filter((record) => notNotifiedSince(record, now)),
    countDue: async (now) => (await dueBy(db, now)).length,
    nextFireAfter: (now) => nextFireAfter(db, now),
    markNotified: (shown, at) => markNotified(ctx, shown, at),
  };
}
