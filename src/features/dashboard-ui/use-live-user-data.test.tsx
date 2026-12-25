import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { seedUserData } from '../../../tests/support/user-data';
import { createFollowUpStore } from '@/features/follow-ups/follow-up-store';
import { EMPTY_USER_DATA } from '@/features/search/repo-view';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { ForkStatus } from '@/shared/db/types';
import { useLiveUserData, type LiveUserData } from './use-live-user-data';
import { createUserStores, uiSyncMeta } from './user-stores';

// The user data of the dashboard, live from IndexedDB: indexed by repository for the views, with
// the tag vocabulary, and a new object only when a write changed something.

async function clearUserTables(): Promise<void> {
  const db = getDb();
  await Promise.all(
    [
      ...[db.tags, db.repoTags, db.notes, db.links, db.savedRepos],
      ...[db.folders, db.folderItems, db.listsSnapshot, db.followUps],
    ].map((t) => t.clear()),
  );
}

/** Waits for the first read: before it the state is the empty placeholder. */
async function firstRead(result: { readonly current: LiveUserData }): Promise<void> {
  await waitFor(() => {
    expect(result.current.data).not.toBe(EMPTY_USER_DATA);
  });
}

beforeEach(async () => {
  await clearUserTables();
});

describe('useLiveUserData', () => {
  it('indexes the live records by repository and lists the live tags', async () => {
    await seedUserData(getDb());
    const { result } = renderHook(() => useLiveUserData());

    await waitFor(() => {
      expect(result.current.hasData).toBe(true);
    });
    const { data, tags } = result.current;
    expect(tags.map((tag) => tag.name)).toEqual(['kept']);
    expect(data.tagsByRepo.get(1)?.map((tag) => tag.name)).toEqual(['kept']);
    expect(data.tagsByRepo.has(5)).toBe(false);
    expect(data.noteByRepo.get(2)).toBe('a note');
    expect(data.linksByRepo.get(3)).toEqual([{ title: 'example.com', host: 'example.com' }]);
    expect(data.savedAtByRepo.has(4)).toBe(true);
    expect(result.current.failed).toBe(false);
  });

  it('follows writes, and keeps the same object while nothing changes', async () => {
    const { result, rerender } = renderHook(() => useLiveUserData());
    await firstRead(result);
    expect(result.current.data.noteByRepo.size).toBe(0);
    expect(result.current.hasData).toBe(false);
    const before = result.current.data;
    rerender();
    expect(result.current.data).toBe(before);

    await createUserStores(getDb()).notes.save(9, 'written later');

    await waitFor(() => {
      expect(result.current.data.noteByRepo.get(9)).toBe('written later');
    });
    expect(result.current.hasData).toBe(true);
  });

  it('counts tombstones as no data', async () => {
    const stores = createUserStores(getDb());
    await stores.notes.save(4, 'soon gone');
    await stores.notes.save(4, '');
    const { result } = renderHook(() => useLiveUserData());

    await firstRead(result);
    expect(result.current.data.noteByRepo.size).toBe(0);
    expect(result.current.hasData).toBe(false);
  });

  it('joins the folders and their memberships, and counts a live folder as data (T4.07)', async () => {
    const stores = createUserStores(getDb());
    const { result } = renderHook(() => useLiveUserData());
    await firstRead(result);
    const research = await stores.folders.create({ name: 'Research' });
    const papers = await stores.folders.create({
      name: 'Papers',
      parentId: research.success ? research.data.id : null,
    });
    const papersId = papers.success ? papers.data.id : '';
    await stores.folderItems.add(papersId, 12);

    await waitFor(() => {
      expect(result.current.data.foldersByRepo.get(12)?.direct).toEqual([papersId]);
    });
    expect(result.current.data.folderTree.byId.size).toBe(2);
    expect(result.current.hasData).toBe(true);
  });

  it('joins the open follow-ups, and counts a follow-up as data (T5.07)', async () => {
    const db = getDb();
    const followUps = createFollowUpStore(db, { meta: uiSyncMeta(db) });
    const { result } = renderHook(() => useLiveUserData());
    await firstRead(result);

    await followUps.set(12, { dueAt: Date.parse('2026-11-05T07:00:00Z'), reason: 'Check it' });

    await waitFor(() => {
      expect(result.current.data.followUpsByRepo.get(12)?.reason).toBe('Check it');
    });
    expect(result.current.hasData).toBe(true);
  });

  // Perf (2026-11-12): the popup on a repository page reads every user table only on demand.
  it('reads nothing while disabled, and the user data once enabled', async () => {
    const db = getDb();
    await createUserStores(db).notes.save(3, 'kept');
    const tagReads = vi.spyOn(db.tags, 'toArray');
    const forkReads = vi.spyOn(db.forkStatus, 'toArray');
    const { result, rerender } = renderHook(
      ({ enabled }: { readonly enabled: boolean }) => useLiveUserData({ enabled }),
      { initialProps: { enabled: false } },
    );

    await act(() => new Promise((resolve) => setTimeout(resolve, 30)));
    expect(result.current.data).toBe(EMPTY_USER_DATA);
    expect(tagReads).not.toHaveBeenCalled();
    expect(forkReads).not.toHaveBeenCalled();

    rerender({ enabled: true });
    await waitFor(() => {
      expect(result.current.data.noteByRepo.get(3)).toBe('kept');
    });
  });

  // Review M4: the library tells a failed read from a library without user data.
  it('reports a failed read', async () => {
    const broken = {
      tags: {},
      repoTags: {},
      notes: {},
      links: {},
      savedRepos: {},
      folders: {},
      folderItems: {},
      listsSnapshot: {},
      followUps: {},
      transaction: () => Promise.reject(new Error('the database refused the read')),
    };
    const { result } = renderHook(() =>
      useLiveUserData({ db: broken as unknown as RepoOrganizerDb }),
    );

    await waitFor(() => {
      expect(result.current.failed).toBe(true);
    });
    expect(result.current.hasData).toBe(false);
  });

  it('delivers the writes of a sync at most once per interval', async () => {
    const stores = createUserStores(getDb());
    const { result } = renderHook(() => useLiveUserData({ throttleMs: 300 }));
    await firstRead(result);
    const start = result.current.data;

    await stores.notes.save(1, 'one');
    await stores.notes.save(2, 'two');

    await waitFor(() => {
      expect(result.current.data.noteByRepo.size).toBe(2);
    });
    expect(result.current.data).not.toBe(start);
  });

  // Code review L5 (round 3): "Check now" writes a fork status about once a second, outside a
  // sync; a fork status write must not read every user table again and index them anew.
  it('reads only the fork statuses again after a fork status write', async () => {
    const db = getDb();
    await db.forkStatus.clear();
    const { result } = renderHook(() => useLiveUserData());
    await firstRead(result);
    const tagReads = vi.spyOn(db.tags, 'toArray');
    const tagsBefore = result.current.data.tagsByRepo;

    await db.forkStatus.put({
      repoId: 7,
      fullName: 'example-user/tool',
      parentFullName: 'example-org/tool',
      parentKey: 'example-org/tool',
      state: 'behind',
      aheadBy: 0,
      behindBy: 2,
      checkedAt: '2026-11-08T09:00:00.000Z',
    });

    await waitFor(() => {
      expect(result.current.data.forkByRepo.get(7)?.behindBy).toBe(2);
    });
    expect(tagReads).not.toHaveBeenCalled();
    expect(result.current.data.tagsByRepo).toBe(tagsBefore);
    expect(result.current.data.forksKnown).toBe(true);
  });

  // Code review LOW-3 (D63): the fork statuses can come after the user data. Until both are in,
  // the data does not count as read, or for one render a fork that shows only its original's tags
  // would count as unsorted, and the triage queue would record it.
  it('counts the data as read only once the fork statuses are in too', async () => {
    const db = getDb();
    await db.forkStatus.put({
      repoId: 7,
      fullName: 'example-user/tool',
      parentFullName: 'example-org/tool',
      parentKey: 'example-org/tool',
      state: 'behind',
      aheadBy: 0,
      behindBy: 2,
      checkedAt: '2026-11-08T09:00:00.000Z',
    });
    let release = (): void => undefined;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    // The plain form of toArray, which the hook uses.
    const table = db.forkStatus as unknown as { toArray: () => Promise<readonly ForkStatus[]> };
    const read = table.toArray.bind(table);
    vi.spyOn(table, 'toArray').mockImplementationOnce(async () => {
      await held;
      return read();
    });
    let seen: readonly LiveUserData[] = [];
    const { result } = renderHook(() => {
      const live = useLiveUserData({ db });
      seen = [...seen, live];
      return live;
    });

    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(result.current.data).toBe(EMPTY_USER_DATA);
    act(() => {
      release();
    });

    await waitFor(() => {
      expect(result.current.data.forkByRepo.get(7)?.behindBy).toBe(2);
    });
    const early = seen.filter(
      (live) => live.data !== EMPTY_USER_DATA && live.data.forkByRepo.size === 0,
    );
    expect(early).toEqual([]);
  });

  it('counts the data as read when the fork statuses cannot be read, with none', async () => {
    const db = getDb();
    vi.spyOn(db.forkStatus, 'toArray').mockRejectedValue(new Error('broken'));

    const { result } = renderHook(() => useLiveUserData({ db }));

    await firstRead(result);
    expect(result.current.data.forkByRepo.size).toBe(0);
    expect(result.current.failed).toBe(false);
  });
});
