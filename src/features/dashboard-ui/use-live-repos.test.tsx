import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { setupTestDb } from '../../../tests/support/corpus-sync';
import { createRepoStore } from '@/features/corpus/repo-store';
import { useLiveRepos } from './use-live-repos';

const testDb = setupTestDb();

function ids(repos: readonly { readonly id: number }[] | null): readonly number[] | null {
  return repos === null ? null : repos.map((repo) => repo.id).toSorted((a, b) => a - b);
}

describe('useLiveRepos', () => {
  it('reads the stored repositories and follows each write', async () => {
    const db = testDb();
    await createRepoStore(db).putMany([storedRepo(1)]);
    const { result } = renderHook(() => useLiveRepos({ db }));

    await waitFor(() => {
      expect(ids(result.current.repos)).toEqual([1]);
    });
    await act(async () => {
      await createRepoStore(db).putMany([storedRepo(2)]);
    });

    await waitFor(() => {
      expect(ids(result.current.repos)).toEqual([1, 2]);
    });
    expect(result.current.failed).toBe(false);
  });

  // Review M2: a sync writes page after page; reading the whole table after each one is too much.
  it('reads a burst of writes once per interval while throttled, and once more at the end', async () => {
    const db = testDb();
    const reads = vi.spyOn(db.repos, 'toArray');
    const { result } = renderHook(() => useLiveRepos({ db, throttleMs: 300 }));
    await waitFor(() => {
      expect(result.current.repos).toEqual([]);
    });
    const before = reads.mock.calls.length;

    await act(async () => {
      for (let page = 1; page <= 10; page += 1) {
        await createRepoStore(db).putMany([storedRepo(page)]);
      }
    });

    await waitFor(() => {
      expect(result.current.repos).toHaveLength(10);
    });
    expect(reads.mock.calls.length - before).toBeLessThanOrEqual(2);
  });

  // Perf (2026-11-12): the popup on a repository page reads the whole library only on demand.
  it('reads nothing while disabled, and the stored repositories once enabled', async () => {
    const db = testDb();
    await createRepoStore(db).putMany([storedRepo(1)]);
    const reads = vi.spyOn(db.repos, 'toArray');
    const { result, rerender } = renderHook(
      ({ enabled }: { readonly enabled: boolean }) => useLiveRepos({ db, enabled }),
      { initialProps: { enabled: false } },
    );

    await act(() => new Promise((resolve) => setTimeout(resolve, 30)));
    expect(result.current.repos).toBeNull();
    expect(reads).not.toHaveBeenCalled();

    rerender({ enabled: true });
    await waitFor(() => {
      expect(ids(result.current.repos)).toEqual([1]);
    });
  });

  // Review L11: a broken database is not an empty library.
  it('reports a read that failed instead of an empty list', async () => {
    const db = testDb();
    vi.spyOn(db.repos, 'toArray').mockRejectedValue(new Error('The database is broken.'));
    const { result } = renderHook(() => useLiveRepos({ db }));

    await waitFor(() => {
      expect(result.current.failed).toBe(true);
    });
    expect(result.current.repos).toBeNull();
  });
});
