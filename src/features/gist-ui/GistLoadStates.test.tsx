// UI review M4: a read that has not come yet says so, and one that failed says why with
// "Try again", never an empty or "all good" state; a resolution of a note runs once, however
// fast the second press.
import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { playBackground } from '../../../tests/support/background';
import { conflictView, gistOn, gistStatus } from '../../../tests/support/gist-ui';
import { renderIn } from '../../../tests/support/ui';
import { en } from '@/shared/i18n/en';
import { GistSyncSection } from './GistSyncSection';
import { NoteConflictsPage } from './NoteConflictsPage';

const NOW = Date.parse('2026-11-19T12:00:00.000Z');

beforeEach(() => {
  fakeBrowser.reset();
});

describe('the sync state while it loads or fails', () => {
  it('says it is loading until the state comes', async () => {
    playBackground(() => new Promise(() => undefined));
    renderIn('en', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);

    expect(await screen.findByText(en['gistUi.loading'])).toBeTruthy();
  });

  it('says why the state could not be read, and tries again', async () => {
    let fail = true;
    playBackground((message) => {
      if (message.type !== 'gist/status') {
        return 'errors.messaging.unsupported';
      }
      return fail ? 'errors.messaging.unavailable' : { status: gistStatus() };
    });
    renderIn('en', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);

    expect((await screen.findByRole('alert')).textContent).toBe(en['errors.messaging.unavailable']);
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('button', { name: 'Next' })).toBeTruthy();
  });
});

describe('the backup chooser when the list fails', () => {
  it('says why, offers "Try again", and never says there are no backups', async () => {
    let fail = true;
    playBackground((message) => {
      if (message.type === 'gist/status') {
        return { status: gistOn() };
      }
      if (message.type === 'gist/listBackups') {
        return fail ? 'errors.messaging.unavailable' : { backups: [] };
      }
      return 'errors.messaging.unsupported';
    });
    renderIn('en', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'More actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Restore from a backup' }));
    const dialog = screen.getByRole('dialog', { name: 'Which backup to go back to?' });

    expect((await within(dialog).findByRole('alert')).textContent).toBe(
      en['errors.messaging.unavailable'],
    );
    expect(dialog.textContent).not.toContain(en['gistUi.restore.none']);
    expect(within(dialog).getByRole('button', { name: 'Restore' })).toHaveProperty(
      'disabled',
      true,
    );
    fail = false;
    fireEvent.click(within(dialog).getByRole('button', { name: 'Try again' }));

    expect(await within(dialog).findByText(en['gistUi.restore.none'])).toBeTruthy();
  });
});

describe('the notes to review while they load or fail', () => {
  it('says it is loading, then why the list failed, never "all good"', async () => {
    let answer: unknown = new Promise(() => undefined);
    playBackground(() => answer);
    const { unmount } = renderIn('en', <NoteConflictsPage onNavigate={vi.fn()} />);
    expect(await screen.findByText(en['gistUi.loading'])).toBeTruthy();
    unmount();

    answer = 'errors.messaging.unavailable';
    renderIn('en', <NoteConflictsPage onNavigate={vi.fn()} />);

    expect((await screen.findByRole('alert')).textContent).toBe(en['errors.messaging.unavailable']);
    expect(screen.queryByText(en['gistUi.notes.empty'])).toBeNull();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('resolves a note once, however fast the second press', async () => {
    const seen = playBackground((message) =>
      message.type === 'gist/conflicts'
        ? { conflicts: [conflictView('c-1', 1, 'Other', 'Current')], total: 1 }
        : { remaining: 0 },
    );
    renderIn('en', <NoteConflictsPage onNavigate={vi.fn()} />);
    const keep = await screen.findByRole('button', { name: en['gistUi.notes.keep'] });

    fireEvent.click(keep);
    fireEvent.click(keep);

    await vi.waitFor(() => {
      expect(seen).toHaveBeenCalledWith(expect.objectContaining({ type: 'gist/resolveConflict' }));
    });
    expect(seen.mock.calls.filter(([m]) => m.type === 'gist/resolveConflict')).toHaveLength(1);
  });
});
