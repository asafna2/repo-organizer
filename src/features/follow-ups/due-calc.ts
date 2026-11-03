// Due groups and quick picks for follow-up dates (PRD 3.6, T5.03). Everything works on the fire
// time (`nextFireAt`, so a snooze moves an item) in epoch milliseconds, with the zone passed in
// (zoned-time.ts), so the clock changes of any zone are handled and tests can pin one.
// Groups: `overdue` once the time has come (the badge counts these), `today` for the rest of the
// local day, `week` for the next 7 local days (tomorrow to the same weekday next week, so "in a
// week" lands in it), and `later` after that. Quick picks land at 09:00 local time on their day:
// tomorrow, in 3 days, in a week, or in a calendar month (the last day of a shorter month).
import { z } from 'zod';
import type { MessageKey } from '@/shared/i18n/en';
import { err, ok, type Result } from '@/shared/result';
import {
  addDays,
  addMonths,
  epochOfWallTime,
  startOfDay,
  wallTimeOf,
  type CalendarDate,
} from '@/shared/time/zoned-time';

export const DUE_GROUPS = ['overdue', 'today', 'week', 'later'] as const;
export type DueGroup = (typeof DUE_GROUPS)[number];

export const QUICK_PICKS = ['tomorrow', 'in3Days', 'inWeek', 'inMonth'] as const;
export type QuickPick = (typeof QUICK_PICKS)[number];

/** The local time of day of every quick pick and of a custom date without a time. */
export const DEFAULT_DUE_TIME = '09:00';
/** The `week` group holds this many local days after today. */
export const WEEK_DAYS = 7;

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
  /** `HH:MM`, 24-hour local time; DEFAULT_DUE_TIME when absent. */
  readonly time?: string;
}

export interface DueInputError {
  readonly code: 'invalid-date';
  readonly messageKey: MessageKey;
}

const DAY_MS = 24 * 60 * 60_000;
/** The first year a typed date may have (review L6). */
const MIN_YEAR = 1000;
const PICK_DAYS = { tomorrow: 1, in3Days: 3, inWeek: WEEK_DAYS } as const;
const INVALID_DATE: DueInputError = {
  code: 'invalid-date',
  messageKey: 'errors.followUps.invalidDate',
};

const customInputSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/u),
  time: z
    .string()
    .regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/u)
    .optional(),
});

function localDate(epochMs: number, timeZone: string): CalendarDate {
  const { year, month, day } = wallTimeOf(epochMs, timeZone);
  return { year, month, day };
}

function atLocalTime(date: CalendarDate, time: string, timeZone: string): number {
  const [hour = 0, minute = 0] = time.split(':').map(Number);
  return epochOfWallTime({ ...date, hour, minute, second: 0 }, timeZone);
}

/** Computes the group limits once, so grouping thousands of items costs one compare each. */
export function dueWindow(now: number, timeZone: string): DueWindow {
  const today = localDate(now, timeZone);
  return {
    now,
    tomorrowStart: startOfDay(addDays(today, 1), timeZone),
    weekEnd: startOfDay(addDays(today, WEEK_DAYS + 1), timeZone),
  };
}

export function dueGroup(fireAt: number, window: DueWindow): DueGroup {
  if (fireAt <= window.now) {
    return 'overdue';
  }
  if (fireAt < window.tomorrowStart) {
    return 'today';
  }
  return fireAt < window.weekEnd ? 'week' : 'later';
}

/** The items of each group, soonest first (ties keep their order); items without a time are left out. */
export function groupByDue<T>(
  items: readonly T[],
  fireAtOf: (item: T) => number | null,
  window: DueWindow,
): Readonly<Record<DueGroup, readonly T[]>> {
  const timed = items
    .flatMap((item) => {
      const fireAt = fireAtOf(item);
      return fireAt === null ? [] : [{ item, fireAt }];
    })
    .toSorted((a, b) => a.fireAt - b.fireAt);
  const byGroup = Map.groupBy(timed, (entry) => dueGroup(entry.fireAt, window));
  const itemsOf = (group: DueGroup) => (byGroup.get(group) ?? []).map((entry) => entry.item);
  return {
    overdue: itemsOf('overdue'),
    today: itemsOf('today'),
    week: itemsOf('week'),
    later: itemsOf('later'),
  };
}

/** Local calendar days from today to the fire time: negative before today, 0 today. */
export function dueInDays(fireAt: number, now: number, timeZone: string): number {
  const from = localDate(now, timeZone);
  const to = localDate(fireAt, timeZone);
  const days =
    Date.UTC(to.year, to.month - 1, to.day) - Date.UTC(from.year, from.month - 1, from.day);
  return Math.round(days / DAY_MS);
}

/** The instant of a quick pick: 09:00 local time on its day. */
export function quickPickAt(pick: QuickPick, now: number, timeZone: string): number {
  const today = localDate(now, timeZone);
  const day = pick === 'inMonth' ? addMonths(today, 1) : addDays(today, PICK_DAYS[pick]);
  return atLocalTime(day, DEFAULT_DUE_TIME, timeZone);
}

/** `YYYY-MM-DD` of the local day of an instant, as a date field reads and writes it. */
export function localDateValue(epochMs: number, timeZone: string): string {
  const { year, month, day } = localDate(epochMs, timeZone);
  const pad = (value: number, width: number) => String(value).padStart(width, '0');
  return `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`;
}

/**
 * The instant of a local date and time the user typed; an impossible date is refused, and so is a
 * year below 1000 (review L6): a half-typed year such as 0075 would read as 1975.
 */
export function customDueAt(
  input: CustomDueInput,
  timeZone: string,
): Result<number, DueInputError> {
  const parsed = customInputSchema.safeParse(input);
  if (!parsed.success) {
    return err(INVALID_DATE);
  }
  const [year = 0, month = 0, day = 0] = parsed.data.date.split('-').map(Number);
  const date = { year, month, day };
  const normalized = addDays(date, 0);
  if (year < MIN_YEAR || normalized.month !== month || normalized.day !== day) {
    return err(INVALID_DATE);
  }
  return ok(atLocalTime(date, parsed.data.time ?? DEFAULT_DUE_TIME, timeZone));
}
