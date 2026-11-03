// The transitions of a follow-up (FR-08, PRD 3.3, 3.6), as pure functions over its fields. While
// open, a follow-up fires at `nextFireAt = snoozedUntil ?? dueAt`: a snooze moves the item to the
// snooze time and keeps its due date, so the due view, the overdue filter and the follow-up sort
// (all on `nextFireAt`) move it too, and the reminder fires again at the new time. Done and
// deleted follow-ups never fire: their `nextFireAt` is null, which drops them out of the index.
// The store adds SyncMeta and validation (follow-up-store.ts).
import type { FollowUp, IsoDateTime } from '@/shared/db/types';

/** The fields a transition sets; SyncMeta and the key stay with the store. */
export type FollowUpFields = Pick<
  FollowUp,
  'dueAt' | 'snoozedUntil' | 'nextFireAt' | 'reason' | 'status' | 'lastNotifiedAt'
>;

type FireTimeSource = Pick<FollowUp, 'dueAt' | 'snoozedUntil' | 'status' | 'deletedAt'>;

/** `snoozedUntil ?? dueAt` while the follow-up is open and live; null otherwise. */
export function nextFireAtOf(record: FireTimeSource): IsoDateTime | null {
  return record.status === 'open' && record.deletedAt === null
    ? (record.snoozedUntil ?? record.dueAt)
    : null;
}

/** A new follow-up date: open, not snoozed, not notified yet. */
export function opened(dueAt: IsoDateTime, reason: string | null): FollowUpFields {
  return {
    dueAt,
    snoozedUntil: null,
    nextFireAt: dueAt,
    reason,
    status: 'open',
    lastNotifiedAt: null,
  };
}

/** Fires again at `until`; the due date and the last notification stay. */
export function snoozed<T extends FollowUpFields>(record: T, until: IsoDateTime): T {
  return { ...record, snoozedUntil: until, nextFireAt: until };
}

/** Done: kept with its due date and reason, never fires again. */
export function completed<T extends FollowUpFields>(record: T): T {
  return { ...record, status: 'done', snoozedUntil: null, nextFireAt: null };
}

/** The fields of a tombstone: no reason (it may be private) and no fire time. */
export function deleted<T extends FollowUpFields>(record: T): T {
  return { ...record, reason: null, snoozedUntil: null, nextFireAt: null };
}
