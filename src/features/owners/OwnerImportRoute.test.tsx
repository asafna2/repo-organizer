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
const toggleOf = (repo: string) => (name: string) => plain(name).startsWith(`${repo}: switch`);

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

    fireEvent.click(screen.getByRole('button', { name: en['ownerImport.undo'] }));
    expect(await screen.findByText(en['ownerImport.state.undone'])).toBeTruthy();
    expect(seen).toHaveBeenCalledWith({
      type: 'owner/undoImport',
      payload: { login: LOGIN, batchId: 'batch-1' },
    });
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
    expect(screen.queryByRole('button', { name: en['ownerImport.undo'] })).toBeNull();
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
});
