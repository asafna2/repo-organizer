import { describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { SETTINGS_KEY } from '@/features/settings/settings-schema';
import { savedLocale } from './reminder-locale';

// T5.07 (the T5.06 deviation closed): the reminders speak the interface language saved in
// settings.v1, read when they notify, and Hebrew (the default) while none is saved.

describe('savedLocale', () => {
  it('reads the saved interface language', async () => {
    await fakeBrowser.storage.local.set({
      [SETTINGS_KEY]: { locale: 'en', theme: 'system', listMode: 'cards' },
    });

    expect(await savedLocale()()).toBe('en');
  });

  it('falls back to Hebrew without a saved language', async () => {
    expect(await savedLocale()()).toBe('he');
  });
});
