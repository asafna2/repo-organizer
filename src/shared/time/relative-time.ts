// Dates as people say them, "4 minutes ago" or "לפני 4 דקות", for the sync status and the cards.
// Intl.RelativeTimeFormat speaks both languages; the unit grows with the distance from `now`.
import type { Locale } from '@/shared/i18n/locale';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

interface Step {
  /** Distances below this many milliseconds use this unit. */
  readonly below: number;
  readonly unit: Intl.RelativeTimeFormatUnit;
  readonly size: number;
}

const STEPS: readonly Step[] = [
  { below: 45 * MINUTE, unit: 'minute', size: MINUTE },
  { below: 22 * HOUR, unit: 'hour', size: HOUR },
  { below: 26 * DAY, unit: 'day', size: DAY },
  { below: 330 * DAY, unit: 'month', size: 30 * DAY },
  { below: Number.POSITIVE_INFINITY, unit: 'year', size: 365 * DAY },
];

// One formatter per language, built once: cards format their dates on every render.
const FORMATTERS: Readonly<Record<Locale, Intl.RelativeTimeFormat>> = {
  he: new Intl.RelativeTimeFormat('he', { numeric: 'auto' }),
  en: new Intl.RelativeTimeFormat('en', { numeric: 'auto' }),
};

/** Scaffold for the try-out fix: the text as ICU wrote it. */
export function dropCountEcho(text: string, locale: Locale): string {
  return locale === 'he' ? text.trimEnd() : text;
}

/** `iso` relative to `now` in `locale`: "now", "4 minutes ago", "in 5 minutes"; null if invalid. */
export function formatRelativeTime(iso: string, now: number, locale: Locale): string | null {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) {
    return null;
  }
  const delta = time - now;
  const format = FORMATTERS[locale];
  if (Math.abs(delta) < 45 * SECOND) {
    return format.format(0, 'second');
  }
  const step = STEPS.find(({ below }) => Math.abs(delta) < below) ?? STEPS[STEPS.length - 1];
  return step === undefined ? null : format.format(Math.round(delta / step.size), step.unit);
}
