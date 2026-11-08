import { describe, expect, it } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import type { ListSnapshot } from '@/shared/db/types';
import { DEFAULT_FILTERS, applyFilters } from './filters';
import { DEFAULT_QUERY, parseQuery, serializeQuery } from './query-state';
import { buildRepoViews, indexUserData, toRepoView } from './repo-view';

const FETCHED = '2026-11-03T10:00:00.000Z';

const snapshot: readonly ListSnapshot[] = [
  {
    listId: 'UL_2',
    name: 'Tools',
    description: null,
    isPrivate: true,
    items: [{ nodeId: 'R_example_1', repoId: 1 }],
    fetchedAt: FETCHED,
    folderId: null,
  },
  {
    listId: 'UL_1',
    name: 'Reading',
    description: null,
    isPrivate: false,
    items: [
      { nodeId: 'R_example_1', repoId: 1 },
      { nodeId: 'R_example_2', repoId: null },
    ],
    fetchedAt: FETCHED,
    folderId: null,
  },
];

const views = buildRepoViews(
  [storedRepo(1), storedRepo(2), storedRepo(3), storedRepo(4, { nodeId: null })],
  indexUserData({ listsSnapshot: snapshot }),
);

describe('repo-view: GitHub Lists (T4.10)', () => {
  it('joins the lists of each repository by REST id or node id, sorted', () => {
    expect(views.map((view) => [view.id, view.listIds])).toEqual([
      [1, ['UL_1', 'UL_2']],
      [2, ['UL_1']],
      [3, []],
      [4, []],
    ]);
    expect(toRepoView(storedRepo(1)).listIds).toEqual([]);
  });

  // Phase 4 review M6: the 'not in any list' filter is offered once a Lists snapshot exists.
  it('says whether a Lists snapshot exists', () => {
    expect(indexUserData({ listsSnapshot: snapshot }).listsKnown).toBe(true);
    expect(indexUserData({}).listsKnown).toBe(false);
  });

  it('filters the repositories that are in no list', () => {
    const notInList = applyFilters(views, { ...DEFAULT_FILTERS, notInList: true });

    expect(notInList.map((view) => view.id)).toEqual([3, 4]);
  });

  it('keeps the filter in the hash as nolist, after the owner', () => {
    const query = {
      ...DEFAULT_QUERY,
      filters: { ...DEFAULT_FILTERS, owner: 'example-org', notInList: true },
    };

    expect(serializeQuery(query)).toBe('owner=example-org&nolist=1');
    expect(parseQuery('nolist=1').filters.notInList).toBe(true);
    expect(parseQuery('nolist=yes').filters.notInList).toBe(false);
  });
});
