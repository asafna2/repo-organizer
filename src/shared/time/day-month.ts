// A day of the year for the interface, with the month's name ("23 בדצמבר", "December 23"), and
// the same with a 24-hour time ("23 בדצמבר, 15:10"): when the backup was last saved and when the
// new token expires (D62). In the interface language, in the zone given (the browser's when none
// is). Hebrew's own pattern for a date with a time reads "23 בדצמבר בשעה 15:10", so the two parts
// are formatted apart and joined with a comma, as the restore canvas shows them.
import type { Locale } from '@/shared/i18n/locale';

function timeOf(when: number | string): number {
  return typeof when === 'number' ? when : Date.parse(when);
}

export function formatDayMonth(when: number | string, locale: Locale, timeZone?: string): string {
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', timeZone }).format(
    timeOf(when),
  );
}

export function formatDayMonthTime(
  when: number | string,
  locale: Locale,
  timeZone?: string,
): string {
  const time = new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone,
  }).format(timeOf(when));
  return `${formatDayMonth(when, locale, timeZone)}, ${time}`;
}
