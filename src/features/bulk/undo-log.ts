// The undo log (D21, T6.05).
import type { RepoOrganizerDb } from '@/shared/db/db';
import type { UndoEntry } from '@/shared/db/undo-types';
import type { UserStoreDeps, UserStoreError } from '@/shared/db/user-store';
import type { MessageKey } from '@/shared/i18n/en';
import type { Result } from '@/shared/result';
import type { Clock } from '@/shared/time/clock';

export const UNDO_LIMITS = { maxEntries: 20, maxAgeMs: 7 * 24 * 60 * 60_000 } as const;

export interface UndoLogDeps extends UserStoreDeps {
  readonly clock?: Clock;
}

export type StaleReason = 'edited' | 'depends';

export interface StalePatch {
  readonly table: string;
  readonly repoId: number | null;
  readonly reason: StaleReason;
}

export interface UndoOutcome {
  readonly restored: number;
  readonly stale: readonly StalePatch[];
}

export interface UndoReport {
  readonly entry: UndoEntry;
  readonly undoable: number;
  readonly stale: readonly StalePatch[];
}

export type UndoError =
  | { readonly code: 'gone'; readonly messageKey: MessageKey }
  | { readonly code: 'needs-github'; readonly messageKey: MessageKey }
  | UserStoreError;

export interface UndoLog {
  readonly list: () => Promise<readonly UndoEntry[]>;
  readonly inspect: (id: string) => Promise<UndoReport | null>;
  readonly undo: (id: string) => Promise<Result<UndoOutcome, UndoError>>;
}

function notImplemented(): never {
  throw new Error('not implemented');
}

export const createUndoLog: (db: RepoOrganizerDb, deps?: UndoLogDeps) => UndoLog = notImplemented;
