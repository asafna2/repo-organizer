import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { playBackground, type SeenMessage } from '../../../tests/support/background';
import { plain, renderIn } from '../../../tests/support/ui';
import { en } from '@/shared/i18n/en';
import type {
  ImportPreviewView,
  ImportStatusView,
  OwnerRepoRow,
} from '@/shared/messaging/protocol-owners';
import { OwnerImportRoute } from './OwnerImportRoute';

// T7.22 (FR-19, D45, D46, D47, OrgImport.dc.html, security review M3): the owner import lives in
// the dashboard at `#/owner-import/<login>`. The rows come from `owner/listRepos` (forks and
// archived hidden behind a count), each is saved by default or starred, rows already in the
// library are marked and cannot be picked, the preview comes from `owner/import` with nothing
// written, then the start, the progress from `owner/importStatus` and the undo.

const LOGIN = 'example-team';

function row(id: number, name: string, fields: Partial<OwnerRepoRow> = {}): OwnerRepoRow {
  return { id, name, description: null, isFork: false, isArchived: false, state: 'new', ...fields };
}

const ROWS = [
  row(1, 'flight-software', { description: 'The flight software' }),
  row(2, 'ground-station'),
  row(3, 'docs', { state: 'starred' }),
  row(4, 'old-radio', { isArchived: true }),
  row(5, 'lora-driver', { isFork: true }),
];

const PREVIEW: ImportPreviewView = {
  counts: { star: 1, save: 1, skipped: 0, downgraded: 0 },
  createFolders: [LOGIN],
  reuseFolder: null,
  canWriteStars: true,
  estimatedDoneAt: null,
};

function status(fields: Partial<ImportStatusView> = {}): ImportStatusView {
  return {
    batchId: 'batch-1',
    ownerLogin: LOGIN,
    createdAt: '2026-11-03T10:00:00.000Z',
    state: 'done',
    counts: { starPending: 0, starDone: 1, starFailed: 0, saveDone: 1, skipped: 0 },
    createdFolders: 1,
    nextWriteAt: null,
    estimatedDoneAt: null,
    canUndo: true,
    undoBlockedBy: null,
    undoneAt: null,
    ...fields,
  };
}

function answers(canWriteStars: boolean) {
  return (message: SeenMessage): unknown => {
    switch (message.type) {
      case 'owner/listRepos':
        return { ownerType: 'Organization', rows: ROWS, hasNext: false, skipped: 0, canWriteStars };
      case 'owner/importStatus':
        return { status: null };
      case 'owner/import': {
        const { mode } = message.payload as { readonly mode: string };
        return { preview: PREVIEW, status: mode === 'start' ? status() : null };
      }
      case 'owner/undoImport':
        return {
          status: status({ state: 'undone', canUndo: false, undoneAt: '2026-11-03T10:05:00.000Z' }),
        };
      default:
        return 'errors.messaging.unsupported';
    }
  };
}

function renderRoute(login = LOGIN) {
  renderIn('en', <OwnerImportRoute login={login} onNavigate={vi.fn()} />);
}

const list = () =>
  screen.getByRole('list', { name: (name) => plain(name) === `Repositories of ${LOGIN}` });
// t() isolates string parameters (U+2068, U+2069), so names built from a repo name use plain().
// UI review L4: a row's toggle is named by what it shows now and by its repository.
const toggleOf =
  (repo: string, shown: string = en['ownerImport.row.save']) =>
  (name: string) =>
    plain(name) === `${shown} for ${repo}`;

beforeEach(() => {
  fakeBrowser.reset();
});

describe('OwnerImportRoute', () => {
  it('lists the new rows, marks the ones in the library, and hides forks and archived', async () => {
    playBackground(answers(true));
    renderRoute();

    await screen.findByText('flight-software');
    expect(within(list()).getAllByRole('listitem')).toHaveLength(3);
    expect(plain(screen.getByText(/^Hidden:/u).textContent)).toBe(
      'Hidden: 2 forks and archived repositories',
    );
    const docs = screen.getByRole('checkbox', { name: 'docs' });
    expect((docs as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByText(en['ownerImport.state.starred'])).toBeTruthy();
    // Try-out round 2 (#15): the picker says how many of the owner's repositories are there.
    expect(plain(screen.getByText(/^Already in your library/u).textContent)).toBe(
      'Already in your library: 1 of 5',
    );

    fireEvent.click(screen.getByRole('checkbox', { name: en['ownerImport.showHidden'] }));
    expect(within(list()).getAllByRole('listitem')).toHaveLength(5);
    expect(screen.getByText(en['ownerImport.fork'])).toBeTruthy();
  });

  it('previews, starts, follows and undoes an import with one star and one save', async () => {
    const seen = playBackground(answers(true));
    renderRoute();
    fireEvent.click(await screen.findByRole('checkbox', { name: 'flight-software' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'ground-station' }));
    fireEvent.click(screen.getByRole('button', { name: toggleOf('flight-software') }));
    expect(plain(screen.getByText(/repos chosen/u).textContent)).toBe(
      '2 repos chosen: 1 to star, 1 to save',
    );
    expect(
      screen.getByRole('button', { name: toggleOf('flight-software', en['ownerImport.row.star']) }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: en['ownerImport.preview'] }));
    expect(await screen.findByText('One repo will be starred on GitHub.')).toBeTruthy();
    expect(plain(screen.getByText(/new folder is created/u).textContent)).toBe(
      `A new folder is created: ${LOGIN}.`,
    );
    const items = [
      { id: 1, action: 'star', target: { kind: 'owner-folder' } },
      { id: 2, action: 'save', target: { kind: 'owner-folder' } },
    ];
    expect(seen).toHaveBeenCalledWith({
      type: 'owner/import',
      payload: { login: LOGIN, mode: 'preview', items },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Import 2 repos' }));
    expect(await screen.findByText(en['ownerImport.state.done'])).toBeTruthy();
    expect(seen).toHaveBeenCalledWith({
      type: 'owner/import',
      payload: { login: LOGIN, mode: 'start', items },
    });

    fireEvent.click(screen.getByRole('button', { name: en['ownerImport.undoAsk'] }));
    fireEvent.click(screen.getByRole('button', { name: en['ownerImport.undo'] }));
    expect(await screen.findByText(en['ownerImport.state.undone'])).toBeTruthy();
    expect(seen).toHaveBeenCalledWith({
      type: 'owner/undoImport',
      payload: { login: LOGIN, batchId: 'batch-1' },
    });
  });

  // Try-out 2026-11-08: 36 rows were checked one by one. "Select all shown", above the list and
  // in the library's words, picks every new row shown, skips the ones already in the library,
  // reads "mixed" while only some are picked, and the count below follows.
  it('picks every new row shown at once from a box above the list, and clears them', async () => {
    playBackground(answers(true));
    renderRoute();
    await screen.findByText('flight-software');
    const all = screen.getByRole<HTMLInputElement>('checkbox', { name: en['bulk.selectAll'] });
    const box = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name });
    const chosen = () => plain(screen.getByText(/chosen/u).textContent);
    expect(all.compareDocumentPosition(list()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect([all.checked, all.indeterminate]).toEqual([false, false]);

    fireEvent.click(all);
    expect([box('flight-software').checked, box('ground-station').checked]).toEqual([true, true]);
    expect(box('docs').checked).toBe(false);
    expect(chosen()).toBe('2 repos chosen: 0 to star, 2 to save');
    expect([all.checked, all.indeterminate]).toEqual([true, false]);

    fireEvent.click(box('ground-station'));
    expect([all.checked, all.indeterminate]).toEqual([false, true]);
    fireEvent.click(all);
    expect(chosen()).toBe('2 repos chosen: 0 to star, 2 to save');

    fireEvent.click(screen.getByRole('checkbox', { name: en['ownerImport.showHidden'] }));
    expect([all.checked, all.indeterminate]).toEqual([false, true]);
    fireEvent.click(all);
    expect(chosen()).toBe('4 repos chosen: 0 to star, 4 to save');
    fireEvent.click(all);
    expect(chosen()).toBe(en['ownerImport.noneChosen']);
  });

  it('saves only without Starring write, and says why with a way to change the token', async () => {
    playBackground(answers(false));
    renderRoute();

    expect(await screen.findByText(en['ownerImport.noStarWrite'])).toBeTruthy();
    const star = screen.getByRole('button', { name: en['ownerImport.mode.star'] });
    expect(star.getAttribute('aria-disabled')).toBe('true');
    expect(screen.queryByRole('button', { name: toggleOf('flight-software') })).toBeNull();
  });

  it('shows the waiting state and what blocks the undo of an earlier import', async () => {
    const waiting = status({
      state: 'waiting',
      counts: { starPending: 3, starDone: 0, starFailed: 0, saveDone: 2, skipped: 0 },
      nextWriteAt: '2026-11-03T10:10:00.000Z',
      canUndo: false,
      undoBlockedBy: 'errors.ownerImport.pending',
    });
    const answer = answers(true);
    playBackground((message) =>
      message.type === 'owner/importStatus' ? { status: waiting } : answer(message),
    );
    renderRoute();

    expect(await screen.findByText(/Waiting for the write budget/u)).toBeTruthy();
    expect(screen.getByText(en['errors.ownerImport.pending'])).toBeTruthy();
    expect(screen.queryByRole('button', { name: en['ownerImport.undoAsk'] })).toBeNull();
    // Found in the user's testing: the earlier import is named as one, apart from the new flow.
    const earlier = (name: string) => plain(name) === `The earlier import from ${LOGIN}`;
    expect(screen.getByRole('heading', { name: earlier })).toBeTruthy();
  });

  it('goes back from the preview with the choice kept, and says why a start was refused', async () => {
    const answer = answers(true);
    const seen = playBackground((message) => {
      const { mode } = (message.payload ?? {}) as { readonly mode?: string };
      return message.type === 'owner/import' && mode === 'start'
        ? 'errors.ownerImport.notFound'
        : answer(message);
    });
    renderRoute();
    fireEvent.click(await screen.findByRole('checkbox', { name: 'flight-software' }));
    fireEvent.click(screen.getByRole('button', { name: en['ownerImport.preview'] }));
    fireEvent.click(await screen.findByRole('button', { name: en['ownerImport.back'] }));

    const picked = await screen.findByRole<HTMLInputElement>('checkbox', {
      name: 'flight-software',
    });
    expect(picked.checked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: en['ownerImport.preview'] }));
    fireEvent.click(await screen.findByRole('button', { name: 'Import one repo' }));

    expect((await screen.findByRole('alert')).textContent).toBe(en['errors.ownerImport.notFound']);
    expect(screen.getByRole('button', { name: 'Import one repo' })).toBeTruthy();
    expect(seen).toHaveBeenCalledWith({
      type: 'owner/import',
      payload: {
        login: LOGIN,
        mode: 'start',
        items: [{ id: 1, action: 'save', target: { kind: 'owner-folder' } }],
      },
    });
  });

  it('lists the owner again from a fresh picker after an import, on "Import more"', async () => {
    const seen = playBackground(answers(true));
    renderRoute();
    fireEvent.click(await screen.findByRole('checkbox', { name: 'flight-software' }));
    fireEvent.click(screen.getByRole('button', { name: en['ownerImport.preview'] }));
    fireEvent.click(await screen.findByRole('button', { name: 'Import one repo' }));
    const more = await screen.findByRole('button', {
      name: (name) => plain(name) === `Import more from ${LOGIN}`,
    });

    fireEvent.click(more);

    const row = await screen.findByRole<HTMLInputElement>('checkbox', { name: 'flight-software' });
    expect(row.checked).toBe(false);
    const listed = seen.mock.calls.filter(([message]) => message.type === 'owner/listRepos');
    expect(listed).toHaveLength(2);
  });

  it('goes to the token step to change a token that cannot star', async () => {
    playBackground(answers(false));
    const onNavigate = vi.fn();
    renderIn('en', <OwnerImportRoute login={LOGIN} onNavigate={onNavigate} />);

    fireEvent.click(await screen.findByRole('button', { name: en['ownerImport.permissions'] }));

    expect(onNavigate).toHaveBeenCalledWith('/onboarding/token');
  });

  it('refuses a login GitHub would not give', () => {
    playBackground(answers(true));
    renderRoute('-not-a-login');

    expect(screen.getByText(en['ownerImport.invalid'])).toBeTruthy();
  });

  it('says why the list could not be loaded', async () => {
    playBackground(() => 'errors.ownerImport.notFound');
    renderRoute();

    await waitFor(() => {
      expect(screen.getAllByRole('alert').map((alert) => alert.textContent)).toContain(
        en['errors.ownerImport.notFound'],
      );
    });
  });

  // Code review M7: the progress of a running import is read again until it is done.
  it('follows a running import, reading its status again until it is done', async () => {
    let reads = 0;
    const answer = answers(true);
    playBackground((message) => {
      if (message.type !== 'owner/importStatus') {
        return answer(message);
      }
      reads += 1;
      const running = { state: 'running', canUndo: false } as const;
      return { status: reads === 1 ? status(running) : status() };
    });
    renderRoute();

    expect(await screen.findByText(en['ownerImport.state.running'])).toBeTruthy();
    expect(
      await screen.findByText(en['ownerImport.state.done'], {}, { timeout: 5000 }),
    ).toBeTruthy();
    expect(reads).toBe(2);
  });
});

/** `owner/listRepos` with `perPage` new rows on each page, and a next page up to `pages`. */
function pagedAnswers(perPage: number, pages: number) {
  const answer = answers(true);
  return (message: SeenMessage): unknown => {
    if (message.type !== 'owner/listRepos') {
      return answer(message);
    }
    const { page } = message.payload as { readonly page: number };
    const rows = Array.from({ length: perPage }, (_, index) => {
      const id = page * 1000 + index;
      return row(id, `repo-${String(id)}`);
    });
    return {
      ownerType: 'Organization',
      rows,
      hasNext: page < pages,
      skipped: 0,
      canWriteStars: true,
    };
  };
}

/** A person's click on "Load more": the button has the focus first. */
function clickLoadMore(): void {
  const more = screen.getByRole('button', { name: en['ownerImport.loadMore'] });
  more.focus();
  fireEvent.click(more);
}

function listedPages(seen: ReturnType<typeof playBackground>): readonly unknown[] {
  return seen.mock.calls
    .filter(([message]) => message.type === 'owner/listRepos')
    .map(([message]) => (message.payload as { readonly page: number }).page);
}

// UI security review L-4: opening the route spends one list request; each further page waits for
// a click. Code review L5: past five pages (500 rows, the most one import takes) the route says
// the list stops there, instead of hiding that the owner has more. L-D: when "Load more" leaves
// after the last page or the cap, the focus goes to the first new row or to the cap message.
describe('OwnerImportRoute, page by page', () => {
  it('lists only the first page when it opens, and the next one on "Load more"', async () => {
    const seen = playBackground(pagedAnswers(3, 2));
    renderRoute();

    expect(await screen.findByText('repo-1000')).toBeTruthy();
    expect(listedPages(seen)).toEqual([1]);
    expect(plain(screen.getByText(/^Listed so far/u).textContent)).toBe('Listed so far: 3');
    clickLoadMore();

    expect(await screen.findByText('repo-2000')).toBeTruthy();
    expect(listedPages(seen)).toEqual([1, 2]);
    expect(within(list()).getAllByRole('listitem')).toHaveLength(6);
    expect(screen.queryByRole('button', { name: en['ownerImport.loadMore'] })).toBeNull();
    expect(screen.getByText('6 repositories in this organization')).toBeTruthy();
    // Code review L11 (round 3): the focus moves after the render that shows the rows.
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole('checkbox', { name: 'repo-2000' }));
    });
  });

  // Code review L6: when no row of the last page can be picked, "Load more" leaves its focus to
  // the list, never to the body.
  it('moves the focus to the list when no new row can be picked', async () => {
    const paged = pagedAnswers(3, 2);
    playBackground((message) => {
      const answer = paged(message);
      const page = (message.payload as { readonly page?: number }).page;
      if (message.type !== 'owner/listRepos' || page !== 2) {
        return answer;
      }
      const listed = answer as { readonly rows: readonly OwnerRepoRow[] };
      return { ...listed, rows: listed.rows.map((each) => ({ ...each, state: 'starred' })) };
    });
    renderRoute();
    await screen.findByText('repo-1000');

    clickLoadMore();

    expect(await screen.findByText('repo-2000')).toBeTruthy();
    await waitFor(() => {
      expect(document.activeElement).toBe(list());
    });
    // Code review L10 (round 3): the list that takes the focus shows the ring of the dashboard.
    expect(list().className).toContain('focus-visible:outline-2');
    expect(list().className).not.toContain('outline-none');
  });

  it('says the list stops at 500 once five pages are listed', async () => {
    const seen = playBackground(pagedAnswers(100, 9));
    renderRoute();
    await screen.findByText('repo-1000');

    for (const page of [2, 3, 4, 5]) {
      clickLoadMore();
      await screen.findByText(`repo-${String(page * 1000)}`);
    }

    expect(listedPages(seen)).toEqual([1, 2, 3, 4, 5]);
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByText(en['ownerImport.capped']));
    });
    expect(screen.getByText(en['ownerImport.capped']).className).toContain(
      'focus-visible:outline-2',
    );
    expect(screen.queryByRole('button', { name: en['ownerImport.loadMore'] })).toBeNull();
  }, 20_000);
});
