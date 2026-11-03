// Due groups and quick picks for follow-up dates (PRD 3.6, T5.03).
import type { MessageKey } from '@/shared/i18n/en';
import type { Result } from '@/shared/result';

export const DUE_GROUPS = ['overdue', 'today', 'week', 'later'] as const;
export type DueGroup = (typeof DUE_GROUPS)[number];

export const QUICK_PICKS = ['tomorrow', 'in3Days', 'inWeek', 'inMonth'] as const;
export type QuickPick = (typeof QUICK_PICKS)[number];

/** The limits of the groups for one moment in one zone, in epoch milliseconds. */
export interface DueWindow {
  readonly now: number;
  /** The start of tomorrow, local time: today ends here. */
  readonly tomorrowStart: number;
  /** The start of the eighth day from today: the next 7 days end here. */
  readonly weekEnd: number;
}

export interface CustomDueInput {
  /** `YYYY-MM-DD`, a local date. */
  readonly date: string;
  /** `HH:MM`, 24-hour local time; 09:00 when absent. */
  readonly time?: string;
}

export interface DueInputError {
  readonly code: 'invalid-date';
  readonly messageKey: MessageKey;
}

function notImplemented(): never {
  throw new Error('not implemented');
}

export const dueWindow: (now: number, timeZone: string) => DueWindow = notImplemented;

export const dueGroup: (fireAt: number, window: DueWindow) => DueGroup = notImplemented;

export const groupByDue: <T>(
  items: readonly T[],
  fireAtOf: (item: T) => number | null,
  window: DueWindow,
) => Readonly<Record<DueGroup, readonly T[]>> = notImplemented;

export const dueInDays: (fireAt: number, now: number, timeZone: string) => number = notImplemented;

export const quickPickAt: (pick: QuickPick, now: number, timeZone: string) => number =
  notImplemented;

export const customDueAt: (
  input: CustomDueInput,
  timeZone: string,
) => Result<number, DueInputError> = notImplemented;
