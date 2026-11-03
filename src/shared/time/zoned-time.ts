// Wall-clock time in an IANA time zone, with Intl only (PRD 3.6).

/** A calendar day; `month` is 1 to 12. */
export interface CalendarDate {
  readonly year: number;
  readonly month: number;
  readonly day: number;
}

/** A local date and time of day in some zone, to the second. */
export interface WallTime extends CalendarDate {
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
}

function notImplemented(): never {
  throw new Error('not implemented');
}

export const systemTimeZone: () => string = notImplemented;

export const isTimeZone: (zone: string) => boolean = notImplemented;

export const wallTimeOf: (epochMs: number, timeZone: string) => WallTime = notImplemented;

export const epochOfWallTime: (wall: WallTime, timeZone: string) => number = notImplemented;

export const startOfDay: (date: CalendarDate, timeZone: string) => number = notImplemented;

export const addDays: (date: CalendarDate, days: number) => CalendarDate = notImplemented;

export const addMonths: (date: CalendarDate, months: number) => CalendarDate = notImplemented;
