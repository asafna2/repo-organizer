// T5.07 (closing the T5.06 deviation on the notification language): the reminders speak the
// interface language saved in settings.v1 (settings-store.ts), read each time they notify, so a
// change of language applies to the next reminder. Without a saved language the default applies:
// Hebrew. The background passes it to the notifier as its `locale`.
import { createSettingsStore, type SettingsStore } from '@/features/settings/settings-store';
import type { Locale } from '@/shared/i18n/locale';

export function savedLocale(
  store: Pick<SettingsStore, 'load'> = createSettingsStore(),
): () => Promise<Locale> {
  return async () => (await store.load()).locale;
}
