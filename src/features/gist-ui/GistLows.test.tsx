// UI review LOWs: the status row never says "Saved to Gist" next to a red dot (L4): a failed last sync
// reads "Not synced" with its red dot; the notice after a restore is announced by a status
// region that was there before its text (the live-region note); the open menu button is marked
// (L7).
import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { playBackground, playGistBackground } from '../../../tests/support/background';
import { gistOn, gistStatus } from '../../../tests/support/gist-ui';
import { renderIn } from '../../../tests/support/ui';
import { en } from '@/shared/i18n/en';
import { GistSyncSection } from './GistSyncSection';

const NOW = Date.parse('2026-11-19T12:00:00.000Z');
const AT = '2026-11-19T11:59:00.000Z';

beforeEach(() => {
  fakeBrowser.reset();
});

describe('the status row after a failed sync (L4)', () => {
  it('reads "Not synced" with a red dot, never "Saved to Gist"', async () => {
    const error = { code: 'race', messageKey: 'errors.gist.race', at: AT } as const;
    playBackground((message) =>
      message.type === 'gist/status'
        ? { status: gistOn({ phase: 'error', lastError: error }) }
        : 'errors.messaging.unsupported',
    );
    renderIn('en', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);

    const row = (await screen.findByRole('button', { name: 'Sync now' })).parentElement;

    expect(within(row as HTMLElement).getByText('Not synced')).toBeTruthy();
    expect(within(row as HTMLElement).queryByText('Saved to Gist')).toBeNull();
    expect(row?.querySelector('[aria-hidden="true"].bg-danger')).not.toBeNull();
  });

  it('reads "Saved to Gist" after a good sync', async () => {
    playBackground((message) =>
      message.type === 'gist/status' ? { status: gistOn() } : 'errors.messaging.unsupported',
    );
    renderIn('en', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);

    const row = (await screen.findByRole('button', { name: 'Sync now' })).parentElement;

    expect(within(row as HTMLElement).getByText('Saved to Gist')).toBeTruthy();
  });
});

describe('the notice after a restore', () => {
  it('lands in a status region that was there before it', async () => {
    playGistBackground(gistOn(), (message) => {
      switch (message.type) {
        case 'gist/listBackups':
          return {
            backups: [{ id: 'b-1', createdAt: AT, pinned: true, beforeRestore: false }],
          };
        case 'gist/restoreBackup':
          return { status: gistStatus() };
        default:
          return 'errors.messaging.unsupported';
      }
    });
    renderIn('en', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'More actions' }));
    const region = screen.getByRole('status');
    expect(region.textContent).toBe('');

    fireEvent.click(screen.getByRole('menuitem', { name: 'Restore from a backup' }));
    const dialog = screen.getByRole('dialog', { name: 'Which backup to go back to?' });
    await within(dialog).findAllByRole('radio');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Restore' }));

    await vi.waitFor(() => {
      expect(screen.getByRole('status').textContent).toBe(en['gistUi.restored.body']);
    });
    expect(screen.getByRole('status')).toBe(region);
  });
});

describe('the menu button (L7)', () => {
  it('is marked while its menu is open', async () => {
    playBackground((message) =>
      message.type === 'gist/status' ? { status: gistOn() } : 'errors.messaging.unsupported',
    );
    renderIn('en', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);
    const more = await screen.findByRole('button', { name: 'More actions' });

    fireEvent.click(more);

    expect(more.className).toContain('bg-sticker-sky');
  });
});
