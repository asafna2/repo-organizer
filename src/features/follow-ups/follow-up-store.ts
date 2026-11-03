// The follow-up date of a repository (FR-08, T5.04).
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { FollowUp } from '@/shared/db/types';
import type { UserStoreDeps, UserStoreError } from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import type { Result } from '@/shared/result';
import type { Clock } from '@/shared/time/clock';

export interface FollowUpInput {
  /** When to come back, as epoch milliseconds (due-calc.ts gives them). */
  readonly dueAt: number;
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
  readonly get: (repoId: number) => Promise<FollowUp | null>;
  readonly listOpen: () => Promise<readonly FollowUp[]>;
  readonly findAll: () => Promise<readonly FollowUp[]>;
  readonly set: (repoId: number, input: FollowUpInput) => Promise<Result<FollowUp, FollowUpError>>;
  readonly snooze: (repoId: number, until: number) => Promise<Result<FollowUp, FollowUpError>>;
  readonly complete: (repoId: number) => Promise<Result<FollowUp, FollowUpError>>;
  readonly remove: (repoId: number) => Promise<Result<void, FollowUpError>>;
  readonly dueForNotification: (now: number) => Promise<readonly FollowUp[]>;
  readonly countDue: (now: number) => Promise<number>;
  readonly nextFireAfter: (now: number) => Promise<number | null>;
  readonly markNotified: (
    repoIds: readonly number[],
    at: number,
  ) => Promise<Result<void, FollowUpError>>;
}

function notImplemented(): never {
  throw new Error('not implemented');
}

export const createFollowUpStore: (db: RepoOrganizerDb, deps?: FollowUpStoreDeps) => FollowUpStore =
  notImplemented;
