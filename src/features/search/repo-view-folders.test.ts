import { describe, expect, it } from 'vitest';
import { deepFreeze, storedRepo } from '../../../tests/fixtures/corpus';
import { folderFixture, folderItemFixture } from '../../../tests/fixtures/folders';
import type { RepoTag, SavedRepo, Tag } from '@/shared/db/types';
import { DEFAULT_FILTERS, applyFilters, folderCounts, type RepoFilters } from './filters';
import { DEFAULT_QUERY } from './query-state';
import { buildRepoViews, indexUserData, toRepoView } from './repo-view';
import { queryRepos } from './search';

const META = { updatedAt: '2026-11-03T10:00:00.000Z', deletedAt: null, deviceId: 'device-test' };
const DELETED = { deletedAt: '2026-11-03T11:00:00.000Z', updatedAt: '2026-11-03T11:00:00.000Z' };

const tag: Tag = { id: 't-1', name: 'kept', normalized: 'kept', color: null, ...META };
const tagging: RepoTag = { repoId: 9, tagId: 't-1', origin: 'manual', ...META };
const saved: SavedRepo = {
  repoId: 7,
  nodeId: null,
  fullName: 'example-user/repo-7',
  savedAt: META.updatedAt,
  importBatchId: null,
  ...META,
};

// research > papers > ml, research > tools-sub; tools at the top; `old` was deleted.
const folders = deepFreeze([
  folderFixture('research', { name: 'Research' }),
  folderFixture('papers', { parentId: 'research', name: 'Papers' }),
  folderFixture('ml', { parentId: 'papers', name: 'ML' }),
  folderFixture('tools-sub', { parentId: 'research', name: 'Tools' }),
  folderFixture('tools', { name: 'Tools', position: 2048 }),
  folderFixture('old', { ...DELETED }),
]);

const folderItems = deepFreeze([
  folderItemFixture('ml', 1),
  folderItemFixture('papers', 2),
  folderItemFixture('tools-sub', 2),
  folderItemFixture('tools', 3),
  folderItemFixture('old', 4),
  folderItemFixture('research', 5, DELETED),
]);

// 1-5 starred (1-3 in folders); 6 starred; 7 saved only; 8 gone; 9 tagged; 10 owned; 11 no source.
const NO_SOURCE = { sources: { starred: false, owned: false }, starredAt: null };
const views = buildRepoViews(
  [
    ...[1, 2, 4, 5, 6].map((id) => storedRepo(id)),
    storedRepo(3, { ownerLogin: 'Example-Org', fullName: 'Example-Org/repo-3' }),
    storedRepo(7, NO_SOURCE),
    storedRepo(8, { status: 'gone', goneAt: META.updatedAt }),
    storedRepo(9),
    storedRepo(10, { sources: { starred: false, owned: true }, starredAt: null }),
    storedRepo(11, NO_SOURCE),
  ],
  indexUserData({ tags: [tag], repoTags: [tagging], savedRepos: [saved], folders, folderItems }),
);

function viewOf(id: number) {
  const view = views.find((each) => each.id === id);
  if (view === undefined) {
    throw new Error(`no view ${String(id)}`);
  }
  return view;
}

function ids(filters: Partial<RepoFilters>): readonly number[] {
  return applyFilters(views, { ...DEFAULT_FILTERS, ...filters })
    .map((view) => view.id)
    .toSorted((a, b) => a - b);
}

describe('repo-view: folders (T4.18)', () => {
  it('joins the live folders of each repository, and their ancestors once each', () => {
    expect(viewOf(1)).toMatchObject({
      folderIds: ['ml'],
      folderScopeIds: ['ml', 'papers', 'research'],
    });
    expect(viewOf(2)).toMatchObject({
      folderIds: ['papers', 'tools-sub'],
      folderScopeIds: ['papers', 'research', 'tools-sub'],
    });
    expect(viewOf(3)).toMatchObject({ folderIds: ['tools'], folderScopeIds: ['tools'] });
  });

  it('ignores a membership in a deleted folder and a removed membership', () => {
    expect(viewOf(4)).toMatchObject({ folderIds: [], folderScopeIds: [] });
    expect(viewOf(5)).toMatchObject({ folderIds: [], folderScopeIds: [] });
    expect(toRepoView(storedRepo(1))).toMatchObject({ folderIds: [], folderScopeIds: [] });
  });

  it('counts the unique repositories of each subtree; one in two subfolders counts once', () => {
    expect(Object.fromEntries(folderCounts(views))).toEqual({
      research: 2,
      papers: 2,
      ml: 1,
      'tools-sub': 1,
      tools: 1,
    });
    expect(folderCounts([]).size).toBe(0);
  });
});

describe('filters: folder, unsorted and owner (T4.06, T4.18, T4.20)', () => {
  it('folder: a parent shows the repositories of its descendants too (D43)', () => {
    expect(ids({ folder: 'research' })).toEqual([1, 2]);
    expect(ids({ folder: 'papers' })).toEqual([1, 2]);
    expect(ids({ folder: 'ml' })).toEqual([1]);
    expect(ids({ folder: 'tools' })).toEqual([3]);
    expect(ids({ folder: 'old' })).toEqual([]);
    expect(ids({ folder: 'missing' })).toEqual([]);
  });

  it('unsorted: active repositories of any source with no tag and no folder at any level', () => {
    expect(ids({ unsorted: true })).toEqual([4, 5, 6, 7, 10]);
    expect(ids({ unsorted: true, gone: 'any' })).toEqual([4, 5, 6, 7, 10]);
  });

  it('owner: one owner, compared without case', () => {
    expect(ids({ owner: 'example-org' })).toEqual([3]);
    expect(ids({ owner: 'EXAMPLE-USER' })).toEqual([1, 2, 4, 5, 6, 7, 9, 10, 11]);
    expect(ids({ owner: 'nobody' })).toEqual([]);
  });

  it('searches inside a folder and its subfolders', () => {
    const query = {
      ...DEFAULT_QUERY,
      text: 'repo-2',
      filters: { ...DEFAULT_FILTERS, folder: 'research' },
    };

    expect(queryRepos(views, query).map((view) => view.id)).toEqual([2]);
    expect(queryRepos(views, { ...query, filters: { ...query.filters, folder: 'tools' } })).toEqual(
      [],
    );
  });
});
