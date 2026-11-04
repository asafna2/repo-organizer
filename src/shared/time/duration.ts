// How long something takes, as people say it (T7.23 scaffold).
import type { Locale } from '@/shared/i18n/locale';

export function formatDuration(ms: number, locale: Locale): string {
  return new Intl.NumberFormat(locale).format(ms);
}
