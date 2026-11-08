import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { storedRepo } from '../../../tests/fixtures/corpus';
import { plain, renderIn, stubElementWidth } from '../../../tests/support/ui';
import { createRepoStore } from '@/features/corpus/repo-store';
import type { SyncStatusState } from '@/features/corpus/use-sync-status';
import { getDb } from '@/shared/db/db';
import { en } from '@/shared/i18n/en';
import { LibraryRoute } from './LibraryRoute';
import { USER_DATA_READ_INTERVAL_MS } from './read-rhythm';
import { createUserStores } from './user-stores';

// T3.09, T3.18, T3.19: the library joins the live user data into its views. The details pane of
// an open repository has the tags, the note and the links; what the user adds there shows on the
// card at once, and search finds it.
const NOW = Date.parse('2026-11-03T10:00:00Z');

const idleSync: SyncStatusState = {
  progress: null,
  status: null,
  error: null,
  authFailed: false,
  start: vi.fn(),
  cancel: vi.fn(),
};

function renderRoute() {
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

function grid(): HTMLElement {
  return screen.getByRole('list', { name: en['grid.label'] });
}

async function openCard(name: string) {
  fireEvent.click(
    await screen.findByRole('button', { name: new RegExp(`details of .?${name}`, 'u') }),
  );
  return screen.findByRole('complementary', { name: en['details.label'] });
}

beforeEach(async () => {
  stubElementWidth(1000);
  vi.stubGlobal('scrollTo', vi.fn());
  window.history.replaceState(null, '', '#/');
  const db = getDb();
  await Promise.all(
    [db.repos, db.tags, db.repoTags, db.notes, db.links, db.savedRepos].map((t) => t.clear()),
  );
  await createRepoStore(db).putMany([
    storedRepo(1, { fullName: 'example-org/catalog', description: 'A catalog of stars' }),
    storedRepo(2, { fullName: 'example-org/atlas', description: 'Maps and tiles' }),
  ]);
});

describe('LibraryRoute', () => {
  it('shows the tags, the note and the links of the open repository', async () => {
    renderRoute();
    const details = await openCard('example-org/atlas');

    expect(within(details).getByRole('heading', { level: 2 }).textContent).toBe(
      'example-org/atlas',
    );
    expect(
      within(details).getByRole('heading', { level: 3, name: en['details.tags'] }),
    ).toBeDefined();
    // The note field shows once the note is read (review H1).
    expect(await within(details).findByRole('textbox', { name: en['details.note'] })).toBeDefined();
    expect(
      within(details).getByRole('heading', { level: 3, name: en['details.links'] }),
    ).toBeDefined();
  });

  // The card follows within the user data's read interval (review M8).
  const WITHIN_A_READ = { timeout: USER_DATA_READ_INTERVAL_MS * 2 };

  it('puts a tag typed in the details on the card within a read interval', async () => {
    renderRoute();
    const details = await openCard('example-org/atlas');
    const picker = within(details).getByRole('combobox', { name: en['tags.picker.label'] });
    fireEvent.change(picker, { target: { value: 'maps' } });
    fireEvent.keyDown(picker, { key: 'Enter' });

    await waitFor(() => {
      expect(within(grid()).getByText('maps')).toBeDefined();
    }, WITHIN_A_READ);
    expect(within(details).getByRole('button', { name: /Remove tag .?maps/u })).toBeDefined();
  });

  it('counts a link added in the details on the card', async () => {
    renderRoute();
    const details = await openCard('example-org/catalog');
    const url = within(details).getByRole('textbox', { name: en['links.url'] });
    fireEvent.change(url, { target: { value: 'drive.google.com/file/d/1' } });
    fireEvent.submit(url);

    await waitFor(() => {
      expect(within(grid()).getByText('1 link')).toBeDefined();
    }, WITHIN_A_READ);
    expect(
      plain(within(details).getByRole('link', { name: /drive\.google\.com/u }).textContent),
    ).toContain('Google Drive');
  });

  // Review M8: outside a sync too, the user data (and with it the 10,000 views) is read again at
  // most once per USER_DATA_READ_INTERVAL_MS, so a note that autosaves while the user types does
  // not rebuild the library every time.
  it('reads the user data again at most once per interval outside a sync', async () => {
    const notes = createUserStores(getDb()).notes;
    renderRoute();
    await screen.findAllByRole('article');
    await new Promise((resolve) => {
      setTimeout(resolve, USER_DATA_READ_INTERVAL_MS);
    });
    await notes.save(1, 'First draft');
    await waitFor(() => {
      expect(within(grid()).getByText('First draft')).toBeDefined();
    });

    await notes.save(1, 'Second draft');
    await new Promise((resolve) => {
      setTimeout(resolve, 300);
    });

    expect(within(grid()).queryByText('Second draft')).toBeNull();
    await waitFor(
      () => {
        expect(within(grid()).getByText('Second draft')).toBeDefined();
      },
      { timeout: USER_DATA_READ_INTERVAL_MS * 2 },
    );
  });

  it('finds a repository by its note', async () => {
    await createUserStores(getDb()).notes.save(1, 'Seeds for the orchard');
    window.history.replaceState(null, '', '#/?q=orchard');
    renderRoute();

    await waitFor(() => {
      expect(
        within(grid())
          .getAllByRole('heading')
          .map((h) => plain(h.textContent)),
      ).toEqual(['example-org/catalog']);
    });
  });
});
