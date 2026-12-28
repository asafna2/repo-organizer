// The settings a test page starts with, stored as a page would have saved them. Each helper merges
// into what is stored, so a test may store the language and the look in either order.
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { SETTINGS_KEY } from '@/features/settings/settings-schema';

/** Merges `fields` into the stored settings record. */
export async function storeSettings(fields: Readonly<Record<string, unknown>>): Promise<void> {
  const current: unknown = (await fakeBrowser.storage.local.get(SETTINGS_KEY))[SETTINGS_KEY];
  const record = typeof current === 'object' && current !== null ? current : {};
  await fakeBrowser.storage.local.set({ [SETTINGS_KEY]: { ...record, ...fields } });
}

/**
 * D8 (since 2026-12-28): a fresh profile opens in English. The tests written against the Hebrew
 * interface keep reading it in Hebrew: they store the language first, as the toggle would.
 */
export async function storeHebrew(): Promise<void> {
  await storeSettings({ locale: 'he' });
}
