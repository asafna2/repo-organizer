import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { renderIn } from '../../../tests/support/ui';
import { folderInfoOf } from '@/features/folders/folder-context';
import { buildFolderTree } from '@/features/folders/folder-tree';
import { toRepoView } from '@/features/search/repo-view';
import { getDb } from '@/shared/db/db';
import { he } from '@/shared/i18n/he';
import { githubRepoOf } from './github-page-repo';
import { createLinkStore } from './link-store';
import { RepoPageScreen, type RepoPageScreenProps } from './RepoPageScreen';
import { usePageEntry } from './use-page-entry';

vi.mock('./use-page-entry', () => ({ usePageEntry: vi.fn() }));

// Code review P-L6: the read of the page's repository is live; when a later run of it fails (a
// short IndexedDB error), the popup says so above the last view it had, instead of putting the
// alert in its place, which dropped the open "Notes and links", a quick save in flight and any
// link text or picks the user had typed.

const URL = 'https://github.com/example-org/atlas';

function screenProps(): RepoPageScreenProps {
  const repo = githubRepoOf(URL);
  if (repo === null) {
    throw new Error('Not a repository page.');
  }
  return {
    tab: { url: URL, title: 'atlas', source: 'tab', stripped: false },
    repo,
    db: getDb(),
    full: { library: null, folders: folderInfoOf(buildFolderTree([])), failed: false },
    links: createLinkStore(getDb()),
    linkFormOpen: false,
    onToggleLinkForm: vi.fn(),
    onOpenDashboard: vi.fn(),
    onSaved: vi.fn(),
  };
}

describe('RepoPageScreen', () => {
  it('keeps the last view of the repository when a later read fails, and says so above', () => {
    const page = {
      entry: toRepoView(storedRepo(1, { fullName: 'example-org/atlas' })),
      tree: buildFolderTree([]),
    };
    vi.mocked(usePageEntry).mockReturnValue({ page, failed: false });
    const props = screenProps();
    const { rerender } = renderIn('he', <RepoPageScreen {...props} />);
    const toggle = screen.getByRole('button', { name: he['popup.repo.notesLinks'] });
    fireEvent.click(toggle);

    vi.mocked(usePageEntry).mockReturnValue({ page, failed: true });
    rerender(<RepoPageScreen {...props} />);

    expect(screen.getByRole('alert').textContent).toBe(he['errors.capture.readFailed']);
    expect(screen.getByRole('button', { name: he['popup.repo.notesLinks'] })).toBe(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
  });

  it('reads the page entry with the setting of the original tags (D63)', () => {
    vi.mocked(usePageEntry).mockReturnValue({ page: null, failed: false });
    const props = screenProps();

    renderIn('en', <RepoPageScreen {...props} forkTags />);

    expect(usePageEntry).toHaveBeenLastCalledWith(props.db, 'example-org/atlas', true);
  });

  it('says that the first read failed when there is no view yet', () => {
    vi.mocked(usePageEntry).mockReturnValue({ page: null, failed: true });

    renderIn('he', <RepoPageScreen {...screenProps()} />);

    expect(screen.getByRole('alert').textContent).toBe(he['errors.capture.readFailed']);
    expect(screen.queryByRole('region', { name: he['popup.repo.title'] })).toBeNull();
  });
});
