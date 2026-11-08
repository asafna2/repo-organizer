// How long something takes, as people say it: "2 seconds", "5 minutes", "2 hours" (or "שעתיים"),
// for the time estimate of a run on GitHub (T7.23, PRD 3.8). The unit grows with the length:
// whole seconds under a minute (rounded up), then minutes, then hours (rounded). A second is the
// least, so nothing takes "0 seconds". Intl.NumberFormat speaks both languages.
import type { Locale } from '@/shared/i18n/locale';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

type DurationUnit = 'second' | 'minute' | 'hour';

function amountOf(ms: number): { readonly unit: DurationUnit; readonly value: number } {
  if (ms < MINUTE) {
    return { unit: 'second', value: Math.max(1, Math.ceil(ms / SECOND)) };
  }
  return ms < HOUR
    ? { unit: 'minute', value: Math.max(1, Math.round(ms / MINUTE)) }
    : { unit: 'hour', value: Math.max(1, Math.round(ms / HOUR)) };
}

/** `ms` in `locale`, in the largest unit that fits: "1 second", "5 minutes", "2 hours". */
export function formatDuration(ms: number, locale: Locale): string {
  const { unit, value } = amountOf(ms);
  return new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'long' }).format(value);
}
