import { describe, expect, it } from 'vitest';
import { folderFixture, folderItemFixture } from '../../../tests/fixtures/folders';
import { EMPTY_USER_DATA, indexUserData } from './repo-view';

// T4.07: the index carries the live folder tree it counted with, so the sidebar, the folder view
// and the cards show the same tree as the filter and the counts use. Folders without
// repositories are part of it too; tombstones are not.

describe('the folder tree of the index', () => {
  it('holds every live folder, those without repositories included', () => {
    const data = indexUserData({
      folders: [
        folderFixture('research'),
        folderFixture('papers', { parentId: 'research' }),
        folderFixture('old', { deletedAt: '2026-11-02T10:00:00.000Z' }),
      ],
      folderItems: [],
    });

    expect(data.folderTree.roots.map((node) => node.folder.id)).toEqual(['research']);
    expect([...data.folderTree.byId.keys()]).toEqual(['research', 'papers']);
  });

  it('is the tree the memberships were counted against', () => {
    const data = indexUserData({
      folders: [folderFixture('research'), folderFixture('papers', { parentId: 'research' })],
      folderItems: [folderItemFixture('papers', 7)],
    });

    expect(data.folderTree.byId.get('papers')?.ancestorIds).toEqual(['research']);
    expect(data.foldersByRepo.get(7)).toEqual({
      direct: ['papers'],
      scope: ['papers', 'research'],
    });
  });

  it('is empty without folders', () => {
    expect(EMPTY_USER_DATA.folderTree.roots).toEqual([]);
    expect(indexUserData({}).folderTree.byId.size).toBe(0);
  });
});
