import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { createLogger } from '@/shared/logger';
import {
  LAST_EXPORT_KEY,
  exportReminderDue,
  loadLastExport,
  saveLastExport,
  watchLastExport,
} from './last-export';

// T3.13, PRD 3.4: `backup.lastExportAt` in storage.local, read through Zod (a bad value counts as
// no export and is logged by key only), written after a successful download, and watched so the
// reminder hides as soon as an export happens on any page.

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-11-03T10:00:00.000Z');

describe('backup.lastExportAt', () => {
  it('reads null before the first export, then the saved time', async () => {
    expect(await loadLastExport()).toBeNull();

    expect(await saveLastExport('2026-11-02T08:00:00.000Z')).toEqual({
      success: true,
      data: undefined,
    });

    expect(await loadLastExport()).toBe('2026-11-02T08:00:00.000Z');
    expect((await fakeBrowser.storage.local.get(LAST_EXPORT_KEY))[LAST_EXPORT_KEY]).toBe(
      '2026-11-02T08:00:00.000Z',
    );
  });

  it('reads an invalid value as no export and logs the key only', async () => {
    await fakeBrowser.storage.local.set({ [LAST_EXPORT_KEY]: 'yesterday' });
    const logger = createLogger({ dev: false });

    expect(await loadLastExport({ logger })).toBeNull();
    expect(logger.entries().map((entry) => entry.context)).toEqual([{ key: LAST_EXPORT_KEY }]);
  });

  it('reports a write that storage refused', async () => {
    const storage = {
      get: () => Promise.resolve({}),
      set: () => Promise.reject(new Error('quota')),
    };

    expect(await saveLastExport('2026-11-02T08:00:00.000Z', { storage })).toEqual({
      success: false,
      error: 'errors.export.storage',
    });
  });

  it('tells a watcher about every new export', async () => {
    const onChange = vi.fn();
    const stop = watchLastExport(onChange);

    await saveLastExport('2026-11-03T09:00:00.000Z');
    await fakeBrowser.storage.local.set({ other: 1 });
    stop();
    await saveLastExport('2026-11-03T09:30:00.000Z');

    expect(onChange.mock.calls).toEqual([['2026-11-03T09:00:00.000Z']]);
  });
});

describe('exportReminderDue', () => {
  it('reminds when there was never an export or the last one is 14 days old', () => {
    expect(exportReminderDue(null, NOW)).toBe(true);
    expect(exportReminderDue(new Date(NOW - 14 * DAY).toISOString(), NOW)).toBe(true);
    expect(exportReminderDue(new Date(NOW - 13 * DAY).toISOString(), NOW)).toBe(false);
    expect(exportReminderDue(new Date(NOW).toISOString(), NOW)).toBe(false);
  });
});
