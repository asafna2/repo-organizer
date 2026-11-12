import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { createRepoStore } from '@/features/corpus/repo-store';
import type { RepoOrganizerDb } from '@/shared/db/db';
import { usePageEntry } from './use-page-entry';

// Perf (2026-11-12): the popup's view of the page's repository is live, so a save or an edit in
// the dashboard shows at once, and a read that fails says so instead of "not in the library".

const testDb = setupTestDb();
const META = { updatedAt: '2026-11-12T10:00:00.000Z', deletedAt: null, deviceId: 'device-test' };

describe('usePageEntry', () => {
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
