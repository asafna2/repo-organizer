// T5.07 (Main.dc.html): how a follow-up date reads on a chip, in the details pane and in the
// follow-up view. The state follows the groups of due-calc.ts on the fire time: `overdue` once the
// time has come (what the badge counts), `today` for the rest of the local day (the only
// highlighted state, D50) and `upcoming` after that. Overdue counts the local days late, or gives
// the hour when the time passed earlier today; then today and tomorrow with the hour, the number
// of days for the next two weeks, and the date after that (with the year when it is another one).
// The hours and dates are formatted for the locale in the zone given (the browser's in the UI).
import type { Locale } from '@/shared/i18n/locale';
import type { Translate } from '@/shared/i18n/translate';
import { wallTimeOf } from '@/shared/time/zoned-time';
import { dueGroup, dueInDays, dueWindow } from './due-calc';

export type DueState = 'overdue' | 'today' | 'upcoming';

export interface DueText {
  readonly state: DueState;
  readonly text: string;
}

export interface DueTextOptions {
  readonly now: number;
  readonly timeZone: string;
  readonly t: Translate;
  readonly locale: Locale;
}

/** Up to this many days ahead a date reads as "In N days"; later ones as a date. */
const DAYS_AS_COUNT = 13;

let formats: ReadonlyMap<string, Intl.DateTimeFormat> = new Map();

/** One formatter per locale, zone and kind: cards format their dates on every render. */
function formatOf(
  locale: Locale,
  timeZone: string,
  kind: 'time' | 'date' | 'dateYear',
): Intl.DateTimeFormat {
  const key = `${locale}|${timeZone}|${kind}`;
  const cached = formats.get(key);
  if (cached !== undefined) {
    return cached;
  }
  const options: Intl.DateTimeFormatOptions =
    kind === 'time'
      ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }
      : { day: 'numeric', month: 'short', ...(kind === 'dateYear' ? { year: 'numeric' } : {}) };
  const created = new Intl.DateTimeFormat(locale, { ...options, timeZone });
  formats = new Map([...formats, [key, created]]);
  return created;
}

function upcomingText(fireAt: number, options: DueTextOptions, time: string): string {
  const { now, timeZone, t, locale } = options;
  const days = dueInDays(fireAt, now, timeZone);
  if (days <= 1) {
    return t('followUps.when.tomorrow', { time });
  }
  if (days <= DAYS_AS_COUNT) {
    return t('followUps.when.inDays', { count: days, time });
  }
  const sameYear = wallTimeOf(fireAt, timeZone).year === wallTimeOf(now, timeZone).year;
  const date = formatOf(locale, timeZone, sameYear ? 'date' : 'dateYear').format(fireAt);
  return t('followUps.when.date', { date, time });
}

export function describeDue(fireAt: number, options: DueTextOptions): DueText {
  const { now, timeZone, t, locale } = options;
  const time = formatOf(locale, timeZone, 'time').format(fireAt);
  const group = dueGroup(fireAt, dueWindow(now, timeZone));
  if (group === 'overdue') {
    const late = -dueInDays(fireAt, now, timeZone);
    const text =
      late > 0
        ? t('followUps.when.overdueDays', { count: late })
        : t('followUps.when.overdueToday', { time });
    return { state: 'overdue', text };
  }
  if (group === 'today') {
    return { state: 'today', text: t('followUps.when.today', { time }) };
  }
  return { state: 'upcoming', text: upcomingText(fireAt, options, time) };
}
