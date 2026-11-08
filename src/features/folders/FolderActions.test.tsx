import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { plain, renderIn, stubElementWidth } from '../../../tests/support/ui';
import { createRepoStore } from '@/features/corpus/repo-store';
import type { SyncStatusState } from '@/features/corpus/use-sync-status';
import { LibraryRoute } from '@/features/dashboard-ui/LibraryRoute';
import { createUserStores } from '@/features/dashboard-ui/user-stores';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { isLive } from '@/shared/sync-meta/sync-meta';

// T4.16, T4.17, FR-18: the folder head's breadcrumbs lead from the top level to the folder, each
// to its folder; "New subfolder" works down to level 4 and is unavailable there, with the reason;
// a rename refuses a sibling's name; "Move to..." offers only valid places (not the folder, not
// its subfolders, nothing past level 4); a deletion lifts the direct subfolders one level, with
// " (2)" on a name clash, and keeps every repository. Every action works from the keyboard.
const NOW = Date.parse('2026-11-03T10:00:00Z');

const idleSync: SyncStatusState = {
  progress: null,
  status: null,
  error: null,
  authFailed: false,
  start: vi.fn(),
  cancel: vi.fn(),
};

function renderAt(hash: string) {
  window.history.replaceState(null, '', hash);
  return renderIn(
    'en',
    <LibraryRoute
      listMode="cards"
      onListModeChange={vi.fn()}
      sync={idleSync}
      now={NOW}
      onNavigate={vi.fn()}
    />,
  );
}

async function create(name: string, parentId: string | null = null): Promise<string> {
  const result = await createUserStores(getDb()).folders.create({ name, parentId });
  if (!result.success) {
    throw new Error(`could not create ${name}`);
  }
  return result.data.id;
}

async function title(name: string): Promise<HTMLElement> {
  return screen.findByRole('heading', { level: 1, name });
}

function actions(): HTMLElement {
  return screen.getByRole('group', { name: en['folders.actions'] });
}

beforeEach(async () => {
  stubElementWidth(1000);
  vi.stubGlobal('scrollTo', vi.fn());
  const db = getDb();
  await Promise.all(
    [db.repos, db.folders, db.folderItems, db.links, db.tags, db.repoTags].map((table) =>
      table.clear(),
    ),
  );
  await createRepoStore(db).putMany([storedRepo(1), storedRepo(2)]);
});

describe('folder breadcrumbs and new subfolders (T4.16)', () => {
  it('shows the path from the top level, each step leading to its folder', async () => {
    const research = await create('Research');
    const papers = await create('Papers', research);
    const drafts = await create('Drafts', papers);
    renderAt(`#/folders/${drafts}`);
    await title('Drafts');
    const crumbs = screen.getByRole('navigation', { name: en['folders.crumbs'] });

    expect(
      within(crumbs)
        .getAllByRole('listitem')
        .map((item) => plain(item.textContent)),
    ).toEqual(['Research', 'Papers', 'Drafts']);
    expect(within(crumbs).getByText('Drafts').getAttribute('aria-current')).toBe('page');
    fireEvent.click(within(crumbs).getByRole('button', { name: 'Research' }));
    expect(window.location.hash).toBe(`#/folders/${research}`);
    // Phase 4 review L2: the crumb left with the old head, so the new heading takes the focus.
    const heading = await title('Research');
    await waitFor(() => {
      expect(document.activeElement).toBe(heading);
    });
  });

  it('makes a subfolder from the head and opens it', async () => {
    const research = await create('Research');
    renderAt(`#/folders/${research}`);
    await title('Research');

    fireEvent.click(within(actions()).getByRole('button', { name: en['folders.newSub'] }));
    const name = screen.getByRole('textbox', { name: en['folders.new.name'] });
    fireEvent.change(name, { target: { value: 'Papers' } });
    fireEvent.submit(name);

    // Phase 4 review L2: until the next read brings the new folder, its route waits instead of
    // saying that the folder no longer exists; then its heading takes the focus.
    await waitFor(() => {
      expect(window.location.hash).not.toBe(`#/folders/${research}`);
    });
    expect(screen.queryByText(en['folders.missing.title'])).toBeNull();
    const heading = await title('Papers');
    const papers = (await getDb().folders.toArray()).find((folder) => folder.name === 'Papers');
    expect(papers?.parentId).toBe(research);
    expect(window.location.hash).toBe(`#/folders/${papers?.id ?? ''}`);
    await waitFor(() => {
      expect(document.activeElement).toBe(heading);
    });
  });

  it('offers no subfolder on level 4, and says why', async () => {
    const one = await create('One');
    const two = await create('Two', one);
    const three = await create('Three', two);
    const four = await create('Four', three);
    renderAt(`#/folders/${four}`);
    await title('Four');
    const button = within(actions()).getByRole('button', { name: en['folders.newSub'] });

    expect(button).toHaveProperty('disabled', true);
    const reason = document.getElementById(button.getAttribute('aria-describedby') ?? '');
    expect(plain(reason?.textContent)).toBe(
      'This folder is on level 4, the deepest level, so it cannot have subfolders.',
    );
  });
});

describe('rename, move and delete (T4.17)', () => {
  it('renames a folder, and refuses the name of a sibling', async () => {
    const research = await create('Research');
    await create('Inspiration', research);
    const papers = await create('Papers', research);
    renderAt(`#/folders/${papers}`);
    await title('Papers');

    fireEvent.click(within(actions()).getByRole('button', { name: en['folders.rename'] }));
    const field = screen.getByRole('textbox', { name: en['folders.rename.name'] });
    expect(field).toHaveProperty('value', 'Papers');
    fireEvent.change(field, { target: { value: 'INSPIRATION' } });
    fireEvent.submit(field);
    expect(plain((await screen.findByRole('alert')).textContent)).toBe(
      'A folder named Inspiration is already in this place.',
    );

    fireEvent.change(field, { target: { value: 'Preprints' } });
    fireEvent.submit(field);
    await title('Preprints');
    expect(screen.queryByRole('textbox', { name: en['folders.rename.name'] })).toBeNull();
  });

  it('moves a folder only to valid places, its subfolders with it', async () => {
    const research = await create('Research');
    const papers = await create('Papers', research);
    await create('Drafts', papers);
    const deep = await create('Deep', await create('Deeper', await create('Archive')));
    renderAt(`#/folders/${papers}`);
    await title('Papers');

    fireEvent.click(within(actions()).getByRole('button', { name: en['folders.move'] }));
    const dialog = screen.getByRole('dialog', { name: /^Move .?Papers.?$/u });
    const places = within(dialog)
      .getAllByRole('radio')
      .map((radio) => plain(radio.closest('label')?.textContent));
    // Not Papers or Drafts (itself and its subfolder), not Research (it is there already), and
    // not Deep (level 3: Papers with Drafts would reach level 5).
    expect(places).toEqual([en['folders.move.top'], '2Archive', '2.1Deeper']);
    expect(deep).not.toBe('');

    fireEvent.click(within(dialog).getByRole('radio', { name: /Archive/u }));
    fireEvent.click(within(dialog).getByRole('button', { name: en['folders.move.submit'] }));

    await waitFor(async () => {
      expect((await getDb().folders.get(papers))?.parentId).not.toBe(research);
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    const crumbs = await screen.findByRole('navigation', { name: en['folders.crumbs'] });
    await waitFor(() => {
      expect(
        within(crumbs)
          .getAllByRole('listitem')
          .map((item) => plain(item.textContent)),
      ).toEqual(['Archive', 'Papers']);
    });
  });

  it('closes the move dialog with Escape and gives the focus back', async () => {
    const research = await create('Research');
    await create('Other');
    renderAt(`#/folders/${research}`);
    await title('Research');
    const move = within(actions()).getByRole('button', { name: en['folders.move'] });
    move.focus();
    fireEvent.click(move);

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(move);
  });

  it('deletes a folder: subfolders move up, a clash gets " (2)", repositories stay', async () => {
    const research = await create('Research');
    await create('Inspiration');
    const papers = await create('Papers', research);
    await create('Inspiration', research);
    const stores = createUserStores(getDb());
    await stores.folderItems.add(research, 1);
    await stores.folderItems.add(papers, 2);
    renderAt(`#/folders/${research}`);
    await title('Research');

    fireEvent.click(within(actions()).getByRole('button', { name: en['folders.delete'] }));
    // Review M3: an alert dialog that says what deleting does, with Cancel focused first, so a
    // second Enter on the Delete action cannot confirm at once.
    const dialog = screen.getByRole('alertdialog', {
      name: /^Delete .?Research.?[?]$/u,
      description: en['folders.delete.body'],
    });
    expect(document.activeElement).toBe(
      within(dialog).getByRole('button', { name: en['folders.cancel'] }),
    );
    fireEvent.click(within(dialog).getByRole('button', { name: en['folders.delete.confirm'] }));

    await waitFor(() => {
      expect(window.location.hash).toBe('#/');
    });
    const live = (await getDb().folders.toArray()).filter(isLive);
    expect(live.map((folder) => folder.name).toSorted()).toEqual([
      'Inspiration',
      'Inspiration (2)',
      'Papers',
    ]);
    expect(live.every((folder) => folder.parentId === null)).toBe(true);
    expect(await getDb().repos.count()).toBe(2);
    expect((await getDb().folderItems.toArray()).filter(isLive)).toEqual([
      expect.objectContaining({ folderId: papers, repoId: 2 }),
    ]);
  });

  // Data loss found in the user's testing (2026-11-08): a folder's note goes with the folder, so
  // the dialog says so before the person confirms.
  it('says that the note goes too when the folder has one', async () => {
    const research = await create('Research');
    await createUserStores(getDb()).folders.setDescription(research, 'Why these repositories.');
    renderAt(`#/folders/${research}`);
    await title('Research');

    fireEvent.click(within(actions()).getByRole('button', { name: en['folders.delete'] }));

    expect(
      screen.getByRole('alertdialog', {
        description: `${en['folders.delete.body']} ${en['folders.delete.bodyNote']}`,
      }),
    ).toBeTruthy();
  });
});

// Phase 4 review L2: deleting a subfolder shows its parent, whose heading takes the focus (the
// dialog's opener left with the deleted folder's head).
describe('focus after deleting a subfolder', () => {
  it('moves the focus to the heading of the parent folder', async () => {
    const research = await create('Research');
    const papers = await create('Papers', research);
    renderAt(`#/folders/${papers}`);
    await title('Papers');

    fireEvent.click(within(actions()).getByRole('button', { name: en['folders.delete'] }));
    const dialog = screen.getByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: en['folders.delete.confirm'] }));

    const heading = await title('Research');
    await waitFor(() => {
      expect(document.activeElement).toBe(heading);
    });
  });
});
