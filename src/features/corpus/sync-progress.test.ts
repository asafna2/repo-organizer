import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { createLogger } from '@/shared/logger';
import {
  SYNC_PROGRESS_KEY,
  createProgressReporter,
  readSyncProgress,
  watchSyncProgress,
  type ProgressStorage,
  type SyncProgress,
} from './sync-progress';

const running: SyncProgress = {
  phase: 'running',
  kind: 'full',
  source: 'starred',
  pages: 3,
  items: 300,
  startedAt: '2026-11-03T10:00:00.000Z',
  updatedAt: '2026-11-03T10:00:05.000Z',
  error: null,
  retryAt: null,
};

describe('sync progress in storage.local', () => {
  it('writes the progress under sync.progress and reads it back', async () => {
    await createProgressReporter().report(running);

    expect((await fakeBrowser.storage.local.get(SYNC_PROGRESS_KEY))[SYNC_PROGRESS_KEY]).toEqual(
      running,
    );
    expect(await readSyncProgress()).toEqual(running);
  });

  it('reads nothing as null, and a damaged value as null with a diagnostic', async () => {
    const log = createLogger({ dev: false });

    expect(await readSyncProgress(fakeBrowser.storage.local, log)).toBeNull();
    await fakeBrowser.storage.local.set({ [SYNC_PROGRESS_KEY]: { ...running, pages: -1 } });
    expect(await readSyncProgress(fakeBrowser.storage.local, log)).toBeNull();
    expect(log.entries()[0]).toMatchObject({ level: 'warn', context: { key: SYNC_PROGRESS_KEY } });
  });

  it('never lets a failing write break the sync', async () => {
    const log = createLogger({ dev: false });
    const broken: ProgressStorage = {
      get: () => Promise.reject(new Error('gone')),
      set: () => Promise.reject(new Error('quota')),
    };

    await expect(createProgressReporter(broken, log).report(running)).resolves.toBeUndefined();
    expect(log.entries()[0]).toMatchObject({ level: 'warn' });
  });

  it('refuses to write an invalid progress value', async () => {
    const log = createLogger({ dev: false });
    const invalid = { ...running, phase: 'paused' } as unknown as SyncProgress;

    await createProgressReporter(fakeBrowser.storage.local, log).report(invalid);

    expect(await readSyncProgress()).toBeNull();
    expect(log.entries()).toHaveLength(1);
  });

  it('tells a watcher about each change of sync.progress only', async () => {
    const seen = vi.fn<(progress: SyncProgress | null) => void>();
    const stop = watchSyncProgress(seen);

    await fakeBrowser.storage.local.set({ other: 1 });
    await createProgressReporter().report(running);
    await fakeBrowser.storage.local.remove(SYNC_PROGRESS_KEY);
    stop();
    await createProgressReporter().report(running);

    expect(seen.mock.calls).toEqual([[running], [null]]);
  });
});
