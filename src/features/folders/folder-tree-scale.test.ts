import { describe, expect, it } from 'vitest';
import { folderChain, folderFixture } from '../../../tests/fixtures/folders';
import { MAX_FOLDER_DEPTH, buildFolderTree, findTreeIssue, repairTree } from './folder-tree';

// Phase 4 review M7: the tree checks stay linear on a crafted tree. A file may hold 5,000 folders
// (MAX_FILE_RECORDS.folders); a chain or a ring of that many is classified in one pass instead
// of a walk up from every folder, and a merge that makes one is repaired as fast. The budgets are
// generous (a full parallel run is slow); the old walks took minutes here.
const SIZE = 5000;
const BUDGET_MS = 2000;

/** A ring of `size` folders: ring-1 (the newest) under ring-<size>, every other under the last. */
function ring(size: number) {
  return Array.from({ length: size }, (_, index) =>
    folderFixture(`ring-${String(index + 1)}`, {
      parentId: `ring-${String(index === 0 ? size : index)}`,
      ...(index === 0 ? { updatedAt: '2026-11-02T10:00:00.000Z' } : {}),
    }),
  );
}

function timed<T>(run: () => T): { readonly value: T; readonly ms: number } {
  const start = performance.now();
  const value = run();
  return { value, ms: performance.now() - start };
}

describe('folder-tree at the size of a file (review M7)', () => {
  it('refuses a 5,000-folder chain as too deep, quickly', () => {
    const { value, ms } = timed(() => findTreeIssue(folderChain(SIZE)));

    expect(value).toEqual({ kind: 'too-deep', folderId: `chain-${String(MAX_FOLDER_DEPTH + 1)}` });
    expect(ms).toBeLessThan(BUDGET_MS);
  });

  it('refuses a 5,000-folder ring as a cycle, quickly', () => {
    const { value, ms } = timed(() => findTreeIssue(ring(SIZE)));

    expect(value).toEqual({ kind: 'cycle', folderId: 'ring-1' });
    expect(ms).toBeLessThan(BUDGET_MS);
  });

  it('repairs a 5,000-folder chain and a 5,000-folder ring into valid trees, quickly', () => {
    const chain = timed(() => repairTree(folderChain(SIZE)));
    const looped = timed(() => repairTree(ring(SIZE)));

    expect(findTreeIssue(chain.value.folders)).toBeNull();
    expect(chain.value.repairs.slice(0, 3)).toEqual([
      { folderId: 'chain-5', rule: 'depth' },
      { folderId: 'chain-9', rule: 'depth' },
      { folderId: 'chain-13', rule: 'depth' },
    ]);
    expect(findTreeIssue(looped.value.folders)).toBeNull();
    expect(looped.value.repairs.slice(0, 2)).toEqual([
      { folderId: 'ring-1', rule: 'cycle' },
      { folderId: 'ring-5', rule: 'depth' },
    ]);
    expect(chain.ms + looped.ms).toBeLessThan(BUDGET_MS * 2);
    expect(buildFolderTree(chain.value.folders).byId.size).toBe(SIZE);
  });
});
