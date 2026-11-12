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
