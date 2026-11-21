// T8.09, SettingsB.dc.html and SettingsActions.dc.html (on): the status row says when the data
// last synced and syncs now; "More actions" is a menu that works by keyboard (arrows, Home, End,
// Escape back to its button) and holds: open the gist, restore from a backup, turn off, delete the
// gist. The notes to review lead to their screen; a failed sync is said with "Try again".
import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { playGistBackground } from '../../../tests/support/background';
import { gistOn, gistStatus, SYNCED_OUTCOME } from '../../../tests/support/gist-ui';
import { plain, renderIn } from '../../../tests/support/ui';
import type { GistStatusView } from '@/shared/messaging/protocol-gist';
import { GistSyncSection } from './GistSyncSection';

const NOW = Date.parse('2026-11-19T12:00:00.000Z');

beforeEach(() => {
  fakeBrowser.reset();
});

function background(status: GistStatusView) {
  return playGistBackground(status, (message) => {
    switch (message.type) {
      case 'gist/syncNow':
        return {
          outcome: SYNCED_OUTCOME,
          status: gistOn({ lastSyncedAt: '2026-11-19T12:00:00.000Z' }),
        };
      case 'gist/disable':
        return { status: gistStatus() };
      default:
        return 'errors.messaging.unsupported';
    }
  });
}

describe('GistSyncSection while sync is on', () => {
  it('says when it synced, and syncs now', async () => {
    const seen = background(gistOn());
    renderIn('he', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);

    const syncNow = await screen.findByRole('button', { name: 'סנכרון עכשיו' });
    expect(plain(syncNow.parentElement?.textContent)).toContain('נשמר ב-Gist');
    expect(plain(syncNow.parentElement?.textContent)).toContain('לפני 4 דקות');
    fireEvent.click(syncNow);

    await vi.waitFor(() => {
      expect(seen).toHaveBeenCalledWith({ type: 'gist/syncNow', payload: {} });
    });
  });

  it('opens its menu from the keyboard, moves through it, and closes on Escape', async () => {
    background(gistOn());
    renderIn('en', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);
    const more = await screen.findByRole('button', { name: 'More actions' });

    expect(more.getAttribute('aria-expanded')).toBe('false');
    fireEvent.keyDown(more, { key: 'ArrowDown' });
    const items = screen.getAllByRole('menuitem');

    expect(more.getAttribute('aria-expanded')).toBe('true');
    expect(items.map((item) => item.textContent)).toEqual([
      'Open the gist on GitHub',
      'Restore from a backup',
      'Turn off sync',
      'Delete the gist',
    ]);
    expect(items[0]?.getAttribute('href')).toBe('https://gist.github.com/example-user/abc123');
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(items[0] as HTMLElement, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(items[3]);
    fireEvent.keyDown(items[3] as HTMLElement, { key: 'Home' });
    expect(document.activeElement).toBe(items[0]);
    fireEvent.keyDown(items[0] as HTMLElement, { key: 'Escape' });

    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(more);
  });

  it('closes its menu on Tab, and lets the focus move on (re-review L9)', async () => {
    background(gistOn());
    renderIn('en', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);
    const button = await screen.findByRole('button', { name: 'More actions' });
    fireEvent.keyDown(button, { key: 'Enter' });
    const item = screen.getAllByRole('menuitem')[1] as HTMLElement;
    item.focus();

    // Tab is not stopped: the browser moves the focus on from where it was.
    expect(fireEvent.keyDown(item, { key: 'Tab' })).toBe(true);

    expect(screen.queryByRole('menu')).toBeNull();
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).not.toBe(button);
  });

  it('turns sync off from the menu', async () => {
    const seen = background(gistOn());
    renderIn('en', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);

    fireEvent.click(await screen.findByRole('button', { name: 'More actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Turn off sync' }));

    expect(await screen.findByRole('button', { name: 'Next' })).toBeTruthy();
    expect(seen).toHaveBeenCalledWith({ type: 'gist/disable', payload: {} });
  });

  it('leads to the notes to review', async () => {
    background(gistOn({ conflicts: 2 }));
    const onNavigate = vi.fn();
    renderIn('he', <GistSyncSection now={NOW} onNavigate={onNavigate} />);

    expect(await screen.findByText('2 הערות לבדיקה')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'לבדיקה' }));

    expect(onNavigate).toHaveBeenCalledWith('/conflicts');
  });

  it('says a sync failed, and tries again', async () => {
    const error = {
      code: 'http',
      messageKey: 'errors.gist.race',
      at: '2026-11-19T11:59:00.000Z',
    } as const;
    const seen = background(gistOn({ phase: 'error', lastError: error }));
    renderIn('en', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);

    expect(await screen.findByText('Sync failed')).toBeTruthy();
    expect(
      screen.getByText('Another device kept writing the gist. The next sync tries again.'),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    await vi.waitFor(() => {
      expect(seen).toHaveBeenCalledWith({ type: 'gist/syncNow', payload: {} });
    });
  });
});
