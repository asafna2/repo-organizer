// Round 3, the user's item 17 (T11.06 brought forward): the status of an own fork joins its view
// with the time of the check, the filter "forks behind their upstream" keeps the forks that lack
// upstream commits (behind or diverged), and the hash keeps the filter as `behind=1`.
import { describe, expect, it } from 'vitest';
import { sampleRepo } from '../../../tests/fixtures/repos';
import type { ForkStatus } from '@/shared/db/types';
import { DEFAULT_FILTERS, applyFilters } from './filters';
import { DEFAULT_QUERY, parseQuery, serializeQuery } from './query-state';
import { buildRepoViews, indexUserData } from './repo-view';

function fork(id: number) {
  return sampleRepo({
    id,
    fullName: `example-user/fork-${String(id)}`,
    isFork: true,
    sources: { starred: false, owned: true },
  });
}

function statusOf(id: number, fields: Partial<ForkStatus>): ForkStatus {
  return {
    repoId: id,
    fullName: `example-user/fork-${String(id)}`,
    parentFullName: `example-org/fork-${String(id)}`,
    parentKey: `example-org/fork-${String(id)}`,
    state: 'identical',
    aheadBy: 0,
    behindBy: 0,
    checkedAt: '2026-11-08T09:00:00.000Z',
    ...fields,
  };
}

const STATUSES = [
  statusOf(1, { state: 'behind', behindBy: 3 }),
  statusOf(2, { state: 'diverged', aheadBy: 1, behindBy: 2 }),
  statusOf(3, { state: 'ahead', aheadBy: 4 }),
  statusOf(4, { state: 'identical' }),
  statusOf(5, { state: null }),
];

function views() {
  const repos = [fork(1), fork(2), fork(3), fork(4), fork(5), fork(6), sampleRepo({ id: 7 })];
  return buildRepoViews(repos, indexUserData({ forkStatus: STATUSES }));
}

describe('fork status on the repo view', () => {
  it('joins the status of a fork with the time of its check, and null without one', () => {
    const [first, , , , , sixth, seventh] = views();

    expect(first?.forkStatus).toEqual(STATUSES[0]);
    expect(sixth?.forkStatus).toBeNull();
    expect(seventh?.forkStatus).toBeNull();
  });

  it('keeps only the forks behind their upstream under the filter', () => {
    const behind = applyFilters(views(), { ...DEFAULT_FILTERS, forkBehind: true });

    expect(behind.map((view) => view.id)).toEqual([1, 2]);
    expect(applyFilters(views(), DEFAULT_FILTERS)).toHaveLength(7);
  });

  // Code review L6 (round 3): a status row can outlive the fork (a repository the user no longer
  // owns, one that went, or one starred only); its chip and the filter show only an own fork's.
  it('joins a status only to an active fork the viewer owns', () => {
    const repos = [
      fork(1),
      sampleRepo({ ...fork(2), sources: { starred: true, owned: false } }),
      sampleRepo({ ...fork(3), status: 'gone', goneAt: '2026-11-07T00:00:00.000Z' }),
      sampleRepo({ ...fork(4), isFork: false }),
    ];
    const statuses = [1, 2, 3, 4].map((id) => statusOf(id, { state: 'behind', behindBy: 1 }));

    const shown = buildRepoViews(repos, indexUserData({ forkStatus: statuses }));

    expect(shown.map((view) => view.forkStatus?.repoId ?? null)).toEqual([1, null, null, null]);
    expect(
      applyFilters(shown, { ...DEFAULT_FILTERS, forkBehind: true }).map((view) => view.id),
    ).toEqual([1]);
  });

  it('keeps the filter in the hash as behind=1, after the earlier parameters', () => {
    const query = { ...DEFAULT_QUERY, filters: { ...DEFAULT_FILTERS, forkBehind: true } };

    expect(serializeQuery(query)).toBe('behind=1');
    expect(parseQuery('behind=1').filters.forkBehind).toBe(true);
    expect(parseQuery('behind=yes').filters.forkBehind).toBe(false);
    expect(parseQuery('').filters.forkBehind).toBe(false);
  });
});
