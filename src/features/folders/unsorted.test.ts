import { describe, expect, it } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { folderFixture, folderItemFixture } from '../../../tests/fixtures/folders';
import type { Repo } from '@/shared/db/types';
import { buildRepoViews, indexUserData } from '@/features/search/repo-view';
import { countUnsorted, isUnsorted, unsortedRepos } from './unsorted';

const META = { updatedAt: '2026-11-03T10:00:00.000Z', deletedAt: null, deviceId: 'device-test' };
const NO_SOURCE = { sources: { starred: false, owned: false }, starredAt: null } as const;

function viewsOf(repos: readonly Repo[]) {
  return buildRepoViews(
    repos,
    indexUserData({
      tags: [{ id: 't', name: 't', normalized: 't', color: null, ...META }],
      repoTags: [{ repoId: 4, tagId: 't', origin: 'manual', ...META }],
      savedRepos: [
        {
          repoId: 3,
          nodeId: null,
          fullName: 'example-user/repo-3',
          savedAt: META.updatedAt,
          importBatchId: null,
          ...META,
        },
      ],
      folders: [folderFixture('top'), folderFixture('deep', { parentId: 'top' })],
      folderItems: [folderItemFixture('deep', 5)],
    }),
  );
}

// 1 starred, 2 owned, 3 saved only, 4 tagged, 5 in a subfolder, 6 gone, 7 no source.
const views = viewsOf([
  storedRepo(1),
  storedRepo(2, { sources: { starred: false, owned: true }, starredAt: null }),
  storedRepo(3, NO_SOURCE),
  storedRepo(4),
  storedRepo(5),
  storedRepo(6, { status: 'gone', goneAt: META.updatedAt }),
  storedRepo(7, NO_SOURCE),
]);

describe('unsorted (FR-07, T4.05)', () => {
  it('holds every active repository with no tag and no folder, from all three sources', () => {
    expect(unsortedRepos(views).map((view) => view.id)).toEqual([1, 2, 3]);
    expect(countUnsorted(views)).toBe(3);
  });

  it('leaves out tagged repositories, repositories in a folder at any level and gone ones', () => {
    const byId = new Map(views.map((view) => [view.id, view]));

    expect([4, 5, 6, 7].map((id) => byId.get(id)).map((view) => view && isUnsorted(view))).toEqual([
      false,
      false,
      false,
      false,
    ]);
  });

  it('is empty for no views', () => {
    expect(unsortedRepos([])).toEqual([]);
    expect(countUnsorted([])).toBe(0);
  });
});
