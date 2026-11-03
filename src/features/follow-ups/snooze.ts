// The transitions of a follow-up (FR-08, PRD 3.3, 3.6).
import type { FollowUp, IsoDateTime } from '@/shared/db/types';

/** The fields a transition sets; SyncMeta and the key stay with the store. */
export type FollowUpFields = Pick<
  FollowUp,
  'dueAt' | 'snoozedUntil' | 'nextFireAt' | 'reason' | 'status' | 'lastNotifiedAt'
>;

type FireTimeSource = Pick<FollowUp, 'dueAt' | 'snoozedUntil' | 'status' | 'deletedAt'>;

function notImplemented(): never {
  throw new Error('not implemented');
}

export const nextFireAtOf: (record: FireTimeSource) => IsoDateTime | null = notImplemented;

export const opened: (dueAt: IsoDateTime, reason: string | null) => FollowUpFields = notImplemented;

export const snoozed: <T extends FollowUpFields>(record: T, until: IsoDateTime) => T =
  notImplemented;

export const completed: <T extends FollowUpFields>(record: T) => T = notImplemented;

export const deleted: <T extends FollowUpFields>(record: T) => T = notImplemented;
