import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { folderFixture, folderItemFixture } from '../../../tests/fixtures/folders';
import { plain, renderIn } from '../../../tests/support/ui';
import { indexUserData, toRepoView } from '@/features/search/repo-view';
import type { FolderItem } from '@/shared/db/types';
import { FolderInfoProvider, folderInfoOf } from './folder-context';
import { FolderChip } from './FolderChip';

// Main.dc.html: the card's strip shows the call number and the name of the repository's first
// folder in the tree's order, and how many more folders hold it; with folders in use, a
// repository in none says "No folder". Without any folder the strip shows nothing of it.
const FOLDERS = [
  folderFixture('research', { name: 'Research', position: 1 }),
  folderFixture('papers', { name: 'Papers', parentId: 'research' }),
  folderFixture('inspiration', { name: 'Inspiration', position: 2 }),
];

function renderChip(
  items: readonly FolderItem[],
  folders = FOLDERS,
  variant: 'card' | 'row' = 'card',
) {
  const data = indexUserData({ folders, folderItems: items });
  return renderIn(
    'en',
    <FolderInfoProvider value={folderInfoOf(data.folderTree)}>
      <span data-testid="chip">
        <FolderChip repo={toRepoView(storedRepo(1), data)} variant={variant} />
      </span>
    </FolderInfoProvider>,
  );
}

describe('FolderChip', () => {
  it('shows the first folder by call number and how many more hold the repository', () => {
    renderChip([folderItemFixture('inspiration', 1), folderItemFixture('papers', 1)]);

    expect(plain(screen.getByTestId('chip').textContent)).toBe('1.1Papers+1');
  });

  it('says "No folder" on a card while folders are in use, and nothing in a row', () => {
    renderChip([]);
    expect(plain(screen.getByTestId('chip').textContent)).toBe('No folder');
  });

  it('shows nothing in a compact row without a folder, or without any folder at all', () => {
    const row = renderChip([], FOLDERS, 'row');
    expect(screen.getByTestId('chip').textContent).toBe('');
    row.unmount();
    renderChip([], []);
    expect(screen.getByTestId('chip').textContent).toBe('');
  });
});
