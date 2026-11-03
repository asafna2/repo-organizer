// A time of day for the interface ("14:05", "2:05 PM"): in the interface language, not the
// browser's, and to the minute (review L3).
import type { Locale } from '@/shared/i18n/locale';

export function formatClockTime(when: number | string, locale: Locale): string {
  const time = typeof when === 'number' ? when : Date.parse(when);
  return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }).format(time);
}
