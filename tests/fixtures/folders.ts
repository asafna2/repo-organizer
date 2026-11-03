import type { Folder, FolderItem } from '../../src/shared/db/types';

// Synthetic folders and folder memberships for the folder tree, store, search and export tests.

export const FOLDER_STAMP = '2026-11-01T10:00:00.000Z';
export const FOLDER_META = { updatedAt: FOLDER_STAMP, deletedAt: null, deviceId: 'device-a' };

/** A live top-level folder `id`, named after its id, at position 1024. */
export function folderFixture(id: string, overrides: Partial<Folder> = {}): Folder {
  return {
    id,
    parentId: null,
    name: id,
    description: null,
    position: 1024,
    githubList: null,
    ...FOLDER_META,
    ...overrides,
  };
}

/** A live membership of repository `repoId` in folder `folderId`. */
export function folderItemFixture(
  folderId: string,
  repoId: number,
  overrides: Partial<FolderItem> = {},
): FolderItem {
  return { folderId, repoId, ...FOLDER_META, ...overrides };
}

/** A chain of `depth` folders `chain-1` (top level) to `chain-<depth>`, each under the last. */
export function folderChain(depth: number, prefix = 'chain'): readonly Folder[] {
  return Array.from({ length: depth }, (_, index) =>
    folderFixture(`${prefix}-${String(index + 1)}`, {
      parentId: index === 0 ? null : `${prefix}-${String(index)}`,
    }),
  );
}
