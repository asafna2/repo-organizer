import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { statusOf } from '../../../tests/support/forks';
import { createRepoStore } from '@/features/corpus/repo-store';
import type { RepoOrganizerDb } from '@/shared/db/db';
import { usePageEntry } from './use-page-entry';

// Perf (2026-11-12): the popup's view of the page's repository is live, so a save or an edit in
// the dashboard shows at once, and a read that fails says so instead of "not in the library".

const testDb = setupTestDb();
const META = { updatedAt: '2026-11-12T10:00:00.000Z', deletedAt: null, deviceId: 'device-test' };

describe('usePageEntry', () => {
  it('reads with the setting of the original tags, and again when it changes (D63)', async () => {
    const db = testDb();
    const fork = { isFork: true, sources: { starred: false, owned: true }, starredAt: null };
    await createRepoStore(db).putMany([
      storedRepo(30, { fullName: 'example-org/tool' }),
      storedRepo(31, { fullName: 'example-user/tool', ...fork }),
    ]);
    await db.forkStatus.put(
      statusOf(31, { fullName: 'example-user/tool', parentKey: 'example-org/tool' }),
    );
    await db.tags.put({ id: 't-ui', name: 'UI', normalized: 'ui', color: null, ...META });
    await db.repoTags.put({ repoId: 30, tagId: 't-ui', origin: 'manual', ...META });
    const { result, rerender } = renderHook(({ on }) => usePageEntry(db, 'example-user/tool', on), {
      initialProps: { on: true },
    });

    await waitFor(() => {
      expect(result.current.page?.entry?.inheritedTags.map((tag) => tag.name)).toEqual(['UI']);
    });
    rerender({ on: false });
    await waitFor(() => {
      expect(result.current.page?.entry?.inheritedTags).toEqual([]);
    });
  });

  it('reads the repository of the page, and follows a write', async () => {
    const db = testDb();
    await createRepoStore(db).putMany([storedRepo(1, { fullName: 'example-org/atlas' })]);
    const { result } = renderHook(() => usePageEntry(db, 'example-org/atlas'));

    await waitFor(() => {
      expect(result.current.page?.entry?.id).toBe(1);
    });
    expect(result.current.page?.entry?.note).toBeNull();

    await db.notes.put({ repoId: 1, body: 'Written in the dashboard.', ...META });

    await waitFor(() => {
      expect(result.current.page?.entry?.note).toBe('Written in the dashboard.');
    });
    expect(result.current.failed).toBe(false);
  });

  // Code review P-L8 (a): a save made in the dashboard while the popup is open shows at once,
  // whether a row of the name comes in (in another case) or a save of a row with no star.
  it('follows a repository that comes into the library while it is open', async () => {
    const db = testDb();
    const noSource = { sources: { starred: false, owned: false }, starredAt: null };
    await createRepoStore(db).putMany([
      storedRepo(3, { fullName: 'example-org/kept', ...noSource }),
    ]);
    const atlas = renderHook(() => usePageEntry(db, 'example-org/atlas'));
    const kept = renderHook(() => usePageEntry(db, 'example-org/kept'));
    await waitFor(() => {
      expect(atlas.result.current.page).not.toBeNull();
      expect(kept.result.current.page).not.toBeNull();
    });
    expect(atlas.result.current.page?.entry).toBeNull();
    expect(kept.result.current.page?.entry).toBeNull();

    await createRepoStore(db).putMany([storedRepo(2, { fullName: 'Example-Org/Atlas' })]);
    const savedAt = META.updatedAt;
    const saved = { repoId: 3, nodeId: null, fullName: 'example-org/kept', importBatchId: null };
    await db.savedRepos.put({ ...saved, savedAt, ...META });

    await waitFor(() => {
      expect(atlas.result.current.page?.entry?.id).toBe(2);
      expect(kept.result.current.page?.entry?.sources.saved).toBe(true);
    });
  });

  it('reports a read that failed', async () => {
    const broken = {
      ...{ repos: {}, savedRepos: {}, tags: {}, repoTags: {}, notes: {}, links: {} },
      ...{ folders: {}, folderItems: {}, followUps: {} },
      transaction: () => Promise.reject(new Error('the database refused the read')),
    };
    const { result } = renderHook(() =>
      usePageEntry(broken as unknown as RepoOrganizerDb, 'example-org/atlas'),
    );

    await waitFor(() => {
      expect(result.current.failed).toBe(true);
    });
    expect(result.current.page).toBeNull();
  });
});
