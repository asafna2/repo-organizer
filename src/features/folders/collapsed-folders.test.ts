import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { createLogger } from '@/shared/logger';
import {
  COLLAPSED_FOLDERS_KEY,
  COLLAPSED_FOLDERS_MAX,
  loadCollapsedFolders,
  saveCollapsedFolders,
  watchCollapsedFolders,
} from './collapsed-folders';

// T4.15, PRD 3.4: `ui.collapsedFolders` in storage.local holds the folders closed in the sidebar
// tree: device UI state, read through Zod, never exported. A bad stored value counts as nothing
// collapsed.

describe('collapsed folders in storage.local', () => {
  it('reads nothing collapsed before anything is stored', async () => {
    expect(await loadCollapsedFolders()).toEqual([]);
  });

  it('stores and reads the collapsed folder ids', async () => {
    const saved = await saveCollapsedFolders(['research', 'tools']);

    expect(saved.success).toBe(true);
    expect(await loadCollapsedFolders()).toEqual(['research', 'tools']);
    expect(await fakeBrowser.storage.local.get(COLLAPSED_FOLDERS_KEY)).toEqual({
      [COLLAPSED_FOLDERS_KEY]: ['research', 'tools'],
    });
  });

  it('treats a bad stored value as nothing collapsed and logs the key only', async () => {
    const logger = createLogger({ dev: false });
    const warn = vi.spyOn(logger, 'warn');
    await fakeBrowser.storage.local.set({ [COLLAPSED_FOLDERS_KEY]: ['ok', 'not ok!'] });

    expect(await loadCollapsedFolders({ logger })).toEqual([]);
    expect(warn).toHaveBeenCalledWith(expect.any(String), { key: COLLAPSED_FOLDERS_KEY });
  });

  it('keeps at most the newest ids when there are too many', async () => {
    const ids = Array.from({ length: COLLAPSED_FOLDERS_MAX + 5 }, (_, i) => `f-${String(i)}`);
    await saveCollapsedFolders(ids);

    const loaded = await loadCollapsedFolders();
    expect(loaded).toHaveLength(COLLAPSED_FOLDERS_MAX);
    expect(loaded.at(-1)).toBe(ids.at(-1));
  });

  it('reports a failed save with a message key', async () => {
    const storage = {
      get: () => Promise.resolve({}),
      set: () => Promise.reject(new Error('quota')),
    };

    const saved = await saveCollapsedFolders(['a'], { storage });
    expect(saved).toEqual({ success: false, error: 'errors.folders.collapsedStorage' });
    expect(
      await loadCollapsedFolders({
        storage: { ...storage, get: () => Promise.reject(new Error('x')) },
      }),
    ).toEqual([]);
  });

  it('tells a watcher about changes from any page', async () => {
    const seen = vi.fn();
    const stop = watchCollapsedFolders(seen);
    await saveCollapsedFolders(['research']);
    stop();
    await saveCollapsedFolders(['other']);

    expect(seen).toHaveBeenCalledTimes(1);
    expect(seen).toHaveBeenCalledWith(['research']);
  });
});
