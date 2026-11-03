// T5.07: the language of the reminders (stub until the implementation).
import type { Locale } from '@/shared/i18n/locale';

export function savedLocale(): () => Promise<Locale> {
  return () => Promise.reject(new Error('not implemented'));
}
