// T8.09, SettingsActions.dc.html: the backup chooser and the delete confirmation, opened from
// "More actions". The chooser lists gist/listBackups with what each backup was taken before, says
// what a restore does (gist.restore.notice), and restores the chosen one; then sync is off and
// the notice after a restore offers to turn it on again. The deletion asks first, as an alert
// dialog; both keep the focus inside and close on Escape.
import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { playGistBackground } from '../../../tests/support/background';
import { gistOn, gistStatus } from '../../../tests/support/gist-ui';
import { renderIn } from '../../../tests/support/ui';
import { en } from '@/shared/i18n/en';
import { he } from '@/shared/i18n/he';
import { GistSyncSection } from './GistSyncSection';

const NOW = Date.parse('2026-11-19T12:00:00.000Z');

const BACKUPS = [
  { id: 'b-3', createdAt: '2026-11-19T09:10:00.000Z', pinned: false, beforeRestore: true },
  { id: 'b-2', createdAt: '2026-11-18T21:40:00.000Z', pinned: true, beforeRestore: false },
  { id: 'b-1', createdAt: '2026-11-12T08:00:00.000Z', pinned: true, beforeRestore: false },
  { id: 'b-0', createdAt: '2026-11-19T08:00:00.000Z', pinned: false, beforeRestore: false },
];

beforeEach(() => {
  fakeBrowser.reset();
});

function background() {
  return playGistBackground(gistOn(), (message) => {
    switch (message.type) {
      case 'gist/listBackups':
        return { backups: BACKUPS };
      case 'gist/restoreBackup':
      case 'gist/deleteGist':
      case 'gist/disable':
        return { status: gistStatus() };
      default:
        return 'errors.messaging.unsupported';
    }
  });
}

async function openMenuItem(name: string) {
  fireEvent.click(await screen.findByRole('button', { name: /More actions|עוד פעולות/u }));
  fireEvent.click(screen.getByRole('menuitem', { name }));
}

describe('the backup chooser', () => {
  it('lists the backups with what each was taken before, and restores the chosen one', async () => {
    const seen = background();
    renderIn('he', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);

    await openMenuItem('שחזור מגיבוי');
    const dialog = await screen.findByRole('dialog', { name: 'לאיזה גיבוי לחזור?' });
    const radios = await within(dialog).findAllByRole('radio');

    expect(radios).toHaveLength(4);
    expect(radios[0]?.getAttribute('aria-describedby')).toBeTruthy();
    expect(dialog.textContent).toContain('לפני שחזור');
    expect(dialog.textContent).toContain('לפני סנכרון');
    expect(dialog.textContent).toContain('הגיבוי הראשון, נשמר תמיד');
    expect(dialog.textContent).toContain(he['gist.restore.notice']);
    fireEvent.click(radios[2] as HTMLElement);
    fireEvent.click(within(dialog).getByRole('button', { name: 'שחזור' }));

    expect(await screen.findByRole('button', { name: 'הפעלת הסנכרון' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe(he['gistUi.restored.body']);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(seen).toHaveBeenCalledWith({
      type: 'gist/restoreBackup',
      payload: { id: 'b-1', confirmed: true },
    });
    fireEvent.click(screen.getByRole('button', { name: 'הפעלת הסנכרון' }));
    expect(screen.getByRole('heading', { name: 'שלב 3: לפני שמפעילים' })).toBeTruthy();
  });

  it('names each backup by its kind, as the logic keeps them (re-review L5)', async () => {
    background();
    renderIn('en', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);

    await openMenuItem('Restore from a backup');
    const dialog = await screen.findByRole('dialog', { name: 'Which backup to go back to?' });
    const radios = await within(dialog).findAllByRole('radio');
    const kinds = radios.map(
      (radio) => document.getElementById(radio.getAttribute('aria-describedby') ?? '')?.textContent,
    );

    // Before a restore; pinned when sync was turned on (the oldest is kept always); rolling.
    expect(kinds).toEqual([
      'Before restore',
      'Before sync',
      'The first backup, kept always',
      'Before sync',
    ]);
  });

  it('closes on Escape without restoring, and gives the focus back', async () => {
    const seen = background();
    renderIn('en', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);

    await openMenuItem('Restore from a backup');
    const dialog = await screen.findByRole('dialog', { name: 'Which backup to go back to?' });
    await within(dialog).findAllByRole('radio');
    fireEvent.keyDown(dialog, { key: 'Escape' });

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(seen).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'gist/restoreBackup' }));
    // UI review M5: the focus is back on the button that opened the menu.
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'More actions' }));
  });
});

describe('the delete confirmation', () => {
  it('asks first as an alert dialog, then deletes the gist', async () => {
    const seen = background();
    renderIn('en', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);

    await openMenuItem('Delete the gist');
    const dialog = screen.getByRole('alertdialog', { name: 'Delete the gist from GitHub?' });

    expect(dialog.textContent).toContain(en['gistUi.delete.body']);
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Cancel' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByRole('button', { name: 'Next' })).toBeTruthy();
    expect(seen).toHaveBeenCalledWith({ type: 'gist/deleteGist', payload: { confirmed: true } });
    // UI review M5: the menu is gone with the sync, so the section's heading takes the focus.
    await vi.waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { name: 'Sync between devices' }),
      );
    });
  });

  it('gives the focus back to "More actions" when it is cancelled', async () => {
    background();
    renderIn('en', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);

    await openMenuItem('Delete the gist');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'More actions' }));
  });
});

describe('turning sync off from the menu (UI review M5)', () => {
  it('moves the focus to the section heading, not to the page', async () => {
    background();
    renderIn('en', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);

    await openMenuItem('Turn off sync');

    await screen.findByRole('button', { name: 'Next' });
    await vi.waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole('heading', { name: 'Sync between devices' }),
      );
    });
  });
});
