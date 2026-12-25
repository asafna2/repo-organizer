// Perf (E2E grid scroll, 2026-12-25): when a sync stops, the dashboard reads the user tables and
// the fork statuses again, in case liveQuery missed a write (A20, `refreshKey`). A read again that
// finds the same rows keeps the same objects, so the library does not build its 10,000 views again
// for nothing right after "Synced"; a read that finds a change, or follows a failed read, delivers.
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { seedUserData } from '../../../tests/support/user-data';
import { EMPTY_USER_DATA } from '@/features/search/repo-view';
import { getDb, type RepoOrganizerDb } from '@/shared/db/db';
import type { ForkStatus } from '@/shared/db/types';
import { sameRows } from './same-rows';
import { useLiveUserData, type LiveUserDataOptions } from './use-live-user-data';
import { createUserStores } from './user-stores';

// The real comparison, counted: only the first read of a subscription may pay for it.
vi.mock('./same-rows', async (importOriginal) => {
  const actual: { sameRows: (a: readonly unknown[], b: readonly unknown[]) => boolean } =
    await importOriginal();
  return { sameRows: vi.fn(actual.sameRows) };
});

const SYNCED = '2026-12-25T10:00:00.000Z';
const SYNCED_AGAIN = '2026-12-25T10:05:00.000Z';

const STATUS: ForkStatus = {
  repoId: 7,
  fullName: 'example-user/tool',
  parentFullName: 'example-org/tool',
  parentKey: 'example-org/tool',
  state: 'behind',
  aheadBy: 0,
  behindBy: 2,
  checkedAt: '2026-11-08T09:00:00.000Z',
};

async function clearTables(db: RepoOrganizerDb): Promise<void> {
  await Promise.all(
    [
      ...[db.tags, db.repoTags, db.notes, db.links, db.savedRepos, db.forkStatus],
      ...[db.folders, db.folderItems, db.listsSnapshot, db.followUps],
    ].map((t) => t.clear()),
  );
}

function renderLive(options: LiveUserDataOptions) {
  return renderHook((props: LiveUserDataOptions) => useLiveUserData(props), {
    initialProps: options,
  });
}

/** Reads again as a sync that stops does, and waits for both reads to land. */
async function readAgain(
  rerender: (props: LiveUserDataOptions) => void,
  props: LiveUserDataOptions,
): Promise<void> {
  const db = getDb();
  const tagReads = vi.spyOn(db.tags, 'toArray');
  const forkReads = vi.spyOn(db.forkStatus, 'toArray');
  rerender(props);
  await waitFor(() => {
    expect(tagReads).toHaveBeenCalled();
    expect(forkReads).toHaveBeenCalled();
  });
  await act(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 30);
    });
  });
  tagReads.mockRestore();
  forkReads.mockRestore();
}

beforeEach(async () => {
  await clearTables(getDb());
});

describe('a read again when a sync stops', () => {
  it('keeps the same user data when it finds the same rows', async () => {
    await seedUserData(getDb());
    const { result, rerender } = renderLive({ refreshKey: '' });
    await waitFor(() => {
      expect(result.current.hasData).toBe(true);
    });
    const before = result.current;

    await readAgain(rerender, { refreshKey: SYNCED });

    expect(result.current).toBe(before);
    expect(result.current.data).toBe(before.data);
  });

  it('keeps the same fork statuses when it finds the same rows', async () => {
    await getDb().forkStatus.put(STATUS);
    const { result, rerender } = renderLive({ refreshKey: '' });
    await waitFor(() => {
      expect(result.current.data.forkByRepo.get(7)?.behindBy).toBe(2);
    });
    const before = result.current;

    await readAgain(rerender, { refreshKey: SYNCED });

    expect(result.current).toBe(before);
    expect(result.current.data.forkByRepo).toBe(before.data.forkByRepo);
  });

  it('delivers a change that only the read again finds', async () => {
    const db = getDb();
    const { result, rerender } = renderLive({ refreshKey: '', enabled: true });
    await waitFor(() => {
      expect(result.current.data).not.toBe(EMPTY_USER_DATA);
    });
    rerender({ refreshKey: '', enabled: false });
    await db.forkStatus.put(STATUS);
    await createUserStores(db).notes.save(2, 'written while nobody watched');

    await readAgain(rerender, { refreshKey: SYNCED, enabled: true });

    expect(result.current.data.noteByRepo.get(2)).toBe('written while nobody watched');
    expect(result.current.data.forkByRepo.get(7)?.behindBy).toBe(2);
  });

  it('clears a failed read when the next read finds the same rows as before it', async () => {
    const db = getDb();
    await seedUserData(db);
    const refusing = { current: false };
    const flaky = new Proxy(db, {
      get(target, key) {
        const value: unknown = Reflect.get(target, key);
        if (key === 'transaction' && refusing.current) {
          return () => Promise.reject(new Error('the database refused the read'));
        }
        return typeof value === 'function'
          ? (value as (...args: never[]) => unknown).bind(target)
          : value;
      },
    });
    const { result, rerender } = renderLive({ refreshKey: '', db: flaky });
    await waitFor(() => {
      expect(result.current.hasData).toBe(true);
    });

    refusing.current = true;
    rerender({ refreshKey: SYNCED, db: flaky });
    await waitFor(() => {
      expect(result.current.failed).toBe(true);
    });
    refusing.current = false;
    await readAgain(rerender, { refreshKey: SYNCED_AGAIN, db: flaky });

    expect(result.current.failed).toBe(false);
    expect(result.current.hasData).toBe(true);
  });

  // Code review (2026-12-25): on a big library the comparison costs tens of milliseconds, and a
  // note autosave reads about once a second. A write always changes a row, so only the first read
  // of a subscription, the read again, is compared.
  it('compares only the first read of a subscription, never a read that follows a write', async () => {
    await seedUserData(getDb());
    const { result, rerender } = renderLive({ refreshKey: '' });
    await waitFor(() => {
      expect(result.current.hasData).toBe(true);
    });
    const compare = vi.mocked(sameRows);
    compare.mockClear();

    await createUserStores(getDb()).notes.save(2, 'typed again');
    await waitFor(() => {
      expect(result.current.data.noteByRepo.get(2)).toBe('typed again');
    });
    expect(compare).not.toHaveBeenCalled();

    await readAgain(rerender, { refreshKey: SYNCED });
    expect(compare).toHaveBeenCalled();
  });

  it('compares with the rows shown last, so a change undone while away still shows', async () => {
    const db = getDb();
    const notes = createUserStores(db).notes;
    await notes.save(2, 'first');
    const firstRow = await db.notes.get(2);
    if (firstRow === undefined) {
      throw new Error('the note was not written');
    }
    const { result, rerender } = renderLive({ refreshKey: '', enabled: true });
    await waitFor(() => {
      expect(result.current.data.noteByRepo.get(2)).toBe('first');
    });
    await notes.save(2, 'second');
    await waitFor(() => {
      expect(result.current.data.noteByRepo.get(2)).toBe('second');
    });

    rerender({ refreshKey: '', enabled: false });
    // An import writes an exported row back exactly as it was (export-import/import.ts).
    await db.notes.put(firstRow);
    await readAgain(rerender, { refreshKey: SYNCED, enabled: true });

    expect(result.current.data.noteByRepo.get(2)).toBe('first');
  });
});
