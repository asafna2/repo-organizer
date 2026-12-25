// D63: the user's own forks and their originals. A fork's status row names its upstream
// (`parentKey`); the original is the repository of that name among the ones the views are built
// from. Only an active own fork links, one level only, and an original lists its own forks.
import { describe, expect, it } from 'vitest';
import { ownFork, statusOf } from '../../../tests/support/forks';
import { sampleRepo } from '../../../tests/fixtures/repos';
import type { ForkStatus, Repo } from '@/shared/db/types';
import { isOwnFork, linkForks } from './fork-links';

function original(id: number, fullName: string, overrides: Partial<Repo> = {}): Repo {
  return sampleRepo({ id, nodeId: `R_${String(id)}`, fullName, ...overrides });
}

function statuses(...rows: readonly ForkStatus[]): ReadonlyMap<number, ForkStatus> {
  return new Map(rows.map((row) => [row.repoId, row]));
}

const UPSTREAM = original(10, 'Example-Org/Fork-1');

describe('linkForks', () => {
  it('links an own fork to the repository its status names, without case', () => {
    const fork = ownFork(1);
    const status = statusOf(1);

    const links = linkForks([UPSTREAM, fork], statuses(status));

    expect(links.originalOf.get(1)).toBe(UPSTREAM);
    expect(links.forksOf.get(10)).toEqual([
      { id: 1, fullName: 'example-user/fork-1', forkStatus: status },
    ]);
    expect(links.originalOf.has(10)).toBe(false);
    expect(links.forksOf.has(1)).toBe(false);
  });

  it('links nothing without a status, a parent, or the parent among the repositories', () => {
    const repos = [UPSTREAM, ownFork(1), ownFork(2), ownFork(3)];
    const rows = statuses(
      statusOf(2, { parentFullName: null, parentKey: null }),
      statusOf(3, { parentFullName: 'example-org/elsewhere', parentKey: 'example-org/elsewhere' }),
    );

    const links = linkForks(repos, rows);

    expect([...links.originalOf.keys()]).toEqual([]);
    expect([...links.forksOf.keys()]).toEqual([]);
  });

  it('links only an active fork the user owns', () => {
    const repos = [
      UPSTREAM,
      sampleRepo({ ...ownFork(1), sources: { starred: true, owned: false } }),
      sampleRepo({ ...ownFork(2), status: 'gone', goneAt: '2026-12-20T00:00:00.000Z' }),
      sampleRepo({ ...ownFork(3), isFork: false }),
    ];
    const parent = { parentFullName: 'example-org/fork-1', parentKey: 'example-org/fork-1' };
    const rows = statuses(statusOf(1), statusOf(2, parent), statusOf(3, parent));

    expect(linkForks(repos, rows).originalOf.size).toBe(0);
    expect(repos.map(isOwnFork)).toEqual([false, false, false, false]);
    expect(isOwnFork(ownFork(4))).toBe(true);
  });

  it('lists several own forks of one original by name', () => {
    const parent = { parentFullName: 'example-org/fork-1', parentKey: 'example-org/fork-1' };
    const second = ownFork(2, { fullName: 'example-team/fork-1' });
    const third = ownFork(3, { fullName: 'example-user/fork-1-again' });
    const rows = statuses(statusOf(1), statusOf(2, parent), statusOf(3, parent));

    const links = linkForks([third, UPSTREAM, second, ownFork(1)], rows);

    expect(links.forksOf.get(10)?.map((fork) => fork.fullName)).toEqual([
      'example-team/fork-1',
      'example-user/fork-1',
      'example-user/fork-1-again',
    ]);
    expect([1, 2, 3].map((id) => links.originalOf.get(id)?.id)).toEqual([10, 10, 10]);
  });

  // One level only: a fork of an own fork links to that fork, never further.
  it('links one level only', () => {
    const middle = ownFork(2, { fullName: 'example-org/fork-1' });
    const rows = statuses(
      statusOf(1),
      statusOf(2, { parentFullName: 'upstream-org/fork-1', parentKey: 'upstream-org/fork-1' }),
    );
    const top = original(30, 'upstream-org/fork-1');

    const links = linkForks([ownFork(1), middle, top], rows);

    expect(links.originalOf.get(1)?.id).toBe(2);
    expect(links.originalOf.get(2)?.id).toBe(30);
    expect(links.forksOf.get(30)?.map((fork) => fork.id)).toEqual([2]);
    expect(links.forksOf.get(2)?.map((fork) => fork.id)).toEqual([1]);
  });

  it('takes the lowest id among the library rows of that name, never a gone one', () => {
    const gone = original(5, 'example-org/fork-1', {
      status: 'gone',
      goneAt: '2026-12-01T00:00:00.000Z',
    });
    const later = original(40, 'example-org/FORK-1');
    const rows = statuses(statusOf(1));

    expect(linkForks([gone, later, UPSTREAM, ownFork(1)], rows).originalOf.get(1)?.id).toBe(10);
    expect(linkForks([gone, ownFork(1)], rows).originalOf.has(1)).toBe(false);
    expect(linkForks([gone, ownFork(1)], rows).forksOf.size).toBe(0);
  });

  it('links only an original the library has: active, and starred, owned or saved', () => {
    const unstarred = original(10, 'example-org/fork-1', {
      sources: { starred: false, owned: false },
      starredAt: null,
    });
    const owned = original(11, 'example-org/fork-1', {
      sources: { starred: false, owned: true },
      starredAt: null,
    });
    const rows = statuses(statusOf(1));

    expect(linkForks([unstarred, ownFork(1)], rows).originalOf.has(1)).toBe(false);
    expect(linkForks([unstarred, ownFork(1)], rows, new Set([10])).originalOf.get(1)?.id).toBe(10);
    expect(linkForks([unstarred, owned, ownFork(1)], rows).originalOf.get(1)?.id).toBe(11);
  });

  it('never links a fork to itself', () => {
    const rows = statuses(
      statusOf(1, { parentFullName: 'example-user/fork-1', parentKey: 'example-user/fork-1' }),
    );

    expect(linkForks([ownFork(1)], rows).originalOf.size).toBe(0);
  });
});
