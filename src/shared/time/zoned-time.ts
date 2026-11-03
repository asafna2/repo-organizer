// Wall-clock time in an IANA time zone, with Intl only (PRD 3.6, D29). Follow-up dates are stored
// as UTC instants, but "tomorrow at 09:00" and "today" are local: they move with the clock
// changes. The zone is always a parameter, never the process zone, so tests can pin
// `Asia/Jerusalem` or `America/New_York` on any machine. A local time inside the spring gap moves
// forward by the gap, and one that happens twice in the autumn fold takes the earlier instant,
// as Temporal's `compatible` disambiguation does.
// Deviation from D29: no date-fns; Intl's zone data is enough and adds no dependency.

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

const DAY_MS = 24 * 60 * 60_000;

let formatters: ReadonlyMap<string, Intl.DateTimeFormat> = new Map();

/** One formatter per zone: building one is slow, and a check uses a handful of zones at most. */
function formatterOf(timeZone: string): Intl.DateTimeFormat {
  const cached = formatters.get(timeZone);
  if (cached !== undefined) {
    return cached;
  }
  const created = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    ...{ year: 'numeric', month: 'numeric', day: 'numeric' },
    ...{ hour: 'numeric', minute: 'numeric', second: 'numeric' },
  });
  formatters = new Map([...formatters, [timeZone, created]]);
  return created;
}

/** The zone of this browser, or UTC when it cannot tell. */
export function systemTimeZone(): string {
  const zone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
  return isTimeZone(zone) ? zone : 'UTC';
}

/** Whether Intl knows the zone. */
export function isTimeZone(zone: string): boolean {
  try {
    formatterOf(zone);
    return true;
  } catch {
    return false;
  }
}

export function wallTimeOf(epochMs: number, timeZone: string): WallTime {
  const parts = formatterOf(timeZone).formatToParts(epochMs);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((entry) => entry.type === type)?.value ?? Number.NaN);
  return {
    ...{ year: part('year'), month: part('month'), day: part('day') },
    ...{ hour: part('hour') % 24, minute: part('minute'), second: part('second') },
  };
}

function asUtc(wall: WallTime): number {
  return Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, wall.second);
}

/** How far the zone's wall clock is ahead of UTC at an instant, in milliseconds. */
function offsetAt(epochMs: number, timeZone: string): number {
  const wholeSeconds = epochMs - (((epochMs % 1000) + 1000) % 1000);
  return asUtc(wallTimeOf(epochMs, timeZone)) - wholeSeconds;
}

function sameWall(a: WallTime, b: WallTime): boolean {
  return asUtc(a) === asUtc(b);
}

/** The instant of a local time; see the file comment for the gap and the fold. */
export function epochOfWallTime(wall: WallTime, timeZone: string): number {
  const local = asUtc(wall);
  // Real zones change their offset at most once within two days, so the offsets a day before and
  // a day after give every candidate.
  const before = local - offsetAt(local - DAY_MS, timeZone);
  const after = local - offsetAt(local + DAY_MS, timeZone);
  const valid = [before, after]
    .filter((candidate) => sameWall(wallTimeOf(candidate, timeZone), wall))
    .toSorted((a, b) => a - b);
  return valid[0] ?? before;
}

/** The first instant of a local day (midnight, or later where midnight was skipped). */
export function startOfDay(date: CalendarDate, timeZone: string): number {
  return epochOfWallTime({ ...date, hour: 0, minute: 0, second: 0 }, timeZone);
}

function dateOfUtc(epochMs: number): CalendarDate {
  const date = new Date(epochMs);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

export function addDays(date: CalendarDate, days: number): CalendarDate {
  return dateOfUtc(Date.UTC(date.year, date.month - 1, date.day + days));
}

/** The same day `months` later, or the last day of that month when it is shorter. */
export function addMonths(date: CalendarDate, months: number): CalendarDate {
  const first = dateOfUtc(Date.UTC(date.year, date.month - 1 + months, 1));
  const lastDay = dateOfUtc(Date.UTC(first.year, first.month, 0)).day;
  return { ...first, day: Math.min(date.day, lastDay) };
}
