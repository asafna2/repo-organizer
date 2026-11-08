import { describe, expect, it } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import type { RepoTag, SavedRepo, Tag } from '@/shared/db/types';
import {
  DEFAULT_FILTERS,
  SOURCE_FILTERS,
  TAG_MODES,
  applyFilters,
  tagFacets,
  type RepoFilters,
} from './filters';
import { buildRepoViews, indexUserData } from './repo-view';

const META = { updatedAt: '2026-11-03T10:00:00.000Z', deletedAt: null, deviceId: 'device-test' };

const tags: readonly Tag[] = ['alpha', 'beta', 'gamma'].map((name) => ({
  id: `t-${name}`,
  name,
  normalized: name,
  color: null,
  ...META,
}));

const tagging = (repoId: number, tagId: string): RepoTag => ({
  repoId,
  tagId,
  origin: 'manual',
  ...META,
});

const saved = (repoId: number): SavedRepo => ({
  repoId,
  nodeId: null,
  fullName: `example-user/repo-${String(repoId)}`,
  savedAt: '2026-11-02T08:00:00.000Z',
  importBatchId: null,
  ...META,
});

// 1: alpha, beta; 2: beta; 3: no tags; 4: saved only, no tags; 5: owned, gamma.
const views = buildRepoViews(
  [
    storedRepo(1),
    storedRepo(2),
    storedRepo(3),
    storedRepo(4, { sources: { starred: false, owned: false }, starredAt: null }),
    storedRepo(5, { sources: { starred: false, owned: true }, starredAt: null }),
  ],
  indexUserData({
    tags,
    repoTags: [
      tagging(1, 't-alpha'),
      tagging(1, 't-beta'),
      tagging(2, 't-beta'),
      tagging(5, 't-gamma'),
    ],
    savedRepos: [saved(4)],
  }),
);

function ids(filters: Partial<RepoFilters>): readonly number[] {
  return applyFilters(views, { ...DEFAULT_FILTERS, ...filters }).map((view) => view.id);
}

describe('DEFAULT_FILTERS (Phase 3)', () => {
  it('selects no tags, any of them, tagged or not, and every source', () => {
    expect(DEFAULT_FILTERS).toMatchObject({ tags: [], tagMode: 'any', untagged: false });
    expect(TAG_MODES).toEqual(['any', 'all']);
    expect(ids({})).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('tag filter', () => {
  it('any: repositories with at least one of the tags', () => {
    expect(ids({ tags: ['t-alpha', 't-gamma'] })).toEqual([1, 5]);
    expect(ids({ tags: ['t-beta'], tagMode: 'any' })).toEqual([1, 2]);
  });

  it('all: repositories with every one of the tags', () => {
    expect(ids({ tags: ['t-alpha', 't-beta'], tagMode: 'all' })).toEqual([1]);
    expect(ids({ tags: ['t-alpha', 't-gamma'], tagMode: 'all' })).toEqual([]);
  });

  it('untagged: repositories without any tag', () => {
    expect(ids({ untagged: true })).toEqual([3, 4]);
  });
});

describe('source filter with saved repositories (FR-19)', () => {
  it('knows the saved source', () => {
    expect(SOURCE_FILTERS).toEqual(['starred', 'owned', 'saved']);
  });

  it('keeps the saved repositories, alone or with another source', () => {
    expect(ids({ sources: ['saved'] })).toEqual([4]);
    expect(ids({ sources: ['owned', 'saved'] })).toEqual([4, 5]);
  });
});

describe('tagFacets', () => {
  it('counts the repositories of each tag among the views, most used first, then by name', () => {
    expect(tagFacets(views).map(({ tag, count }) => [tag.name, count])).toEqual([
      ['beta', 2],
      ['alpha', 1],
      ['gamma', 1],
    ]);
  });

  it('counts within the given views only', () => {
    expect(tagFacets(views.slice(1, 2)).map(({ tag, count }) => [tag.id, count])).toEqual([
      ['t-beta', 1],
    ]);
    expect(tagFacets([])).toEqual([]);
  });
});
