// T8.09, SettingsAlerts.dc.html: the stopped deletion lists what it would delete, entity by
// entity, and confirms with its token (gist/confirmMassDelete while on, gist/enable while off);
// notes that wait say why (too many copies, or a version that cannot be written back); a damaged
// gist offers "Try again" and "Delete and turn on again".
import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { playBackground, playGistBackground } from '../../../tests/support/background';
import {
  connectGistToken,
  gistOn,
  gistStatus,
  SYNCED_OUTCOME,
} from '../../../tests/support/gist-ui';
import { plain, renderIn } from '../../../tests/support/ui';
import { en } from '@/shared/i18n/en';
import type { GistStatusView } from '@/shared/messaging/protocol-gist';
import { GistSyncSection } from './GistSyncSection';

const NOW = Date.parse('2026-11-19T12:00:00.000Z');
const AT = '2026-11-19T11:59:00.000Z';
const MASS = { counts: { repoTags: 40, links: 15, folders: 8 }, token: 'w-1:{}', at: AT };

beforeEach(async () => {
  fakeBrowser.reset();
  await connectGistToken();
});

function background(status: GistStatusView) {
  return playGistBackground(status, (message) => {
    switch (message.type) {
      case 'gist/confirmMassDelete':
      case 'gist/enable':
      case 'gist/syncNow':
        return { outcome: SYNCED_OUTCOME, status: gistOn() };
      case 'gist/deleteGist':
        return { status: gistStatus() };
      default:
        return 'errors.messaging.unsupported';
    }
  });
}

describe('a stopped deletion', () => {
  it('lists the counts, and confirms with its token while sync is on', async () => {
    const error = { code: 'mass-delete', messageKey: 'errors.gist.massDelete', at: AT } as const;
    const seen = background(gistOn({ phase: 'error', lastError: error, massDelete: MASS }));
    renderIn('he', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);

    const alert = await screen.findByRole('region', { name: 'הסנכרון הזה ימחק 63 פריטים' });
    expect(
      within(alert)
        .getAllByRole('listitem')
        .map((item) => plain(item.textContent)),
    ).toEqual(['40 תגים על ריפוזיטוריז', '15 קישורים', '8 תיקיות']);
    expect(screen.queryByText('הסנכרון נכשל')).toBeNull();
    fireEvent.click(within(alert).getByRole('button', { name: 'למחוק ולהמשיך' }));

    await vi.waitFor(() => {
      expect(seen).toHaveBeenCalledWith({
        type: 'gist/confirmMassDelete',
        payload: { token: 'w-1:{}' },
      });
    });
  });

  it('sends the token with gist/enable while sync is off', async () => {
    const seen = background(gistStatus({ massDelete: MASS }));
    renderIn('en', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);

    const alert = await screen.findByRole('region', { name: 'This sync would delete 63 items' });
    fireEvent.click(within(alert).getByRole('button', { name: 'Delete and continue' }));

    await vi.waitFor(() => {
      expect(seen).toHaveBeenCalledWith({
        type: 'gist/enable',
        payload: { acknowledgedSecretNotPrivate: true, confirmMassDelete: 'w-1:{}' },
      });
    });
  });

  it('opens the backup chooser instead', async () => {
    background(gistOn({ massDelete: MASS }));
    renderIn('en', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);

    const alert = await screen.findByRole('region', { name: 'This sync would delete 63 items' });
    fireEvent.click(within(alert).getByRole('button', { name: 'Restore from a backup' }));

    expect(screen.getByRole('dialog', { name: 'Which backup to go back to?' })).toBeTruthy();
  });
});

describe('notes that wait', () => {
  it('says how many wait for copies by the full count, and those that cannot be written', async () => {
    const onNavigate = vi.fn();
    background(gistOn({ waitingNotes: [1, 2], waitingNoteCount: 1200, unwritableNotes: [9] }));
    renderIn('en', <GistSyncSection now={NOW} onNavigate={onNavigate} />);

    expect(await screen.findByText('1,200 notes wait')).toBeTruthy();
    expect(
      screen.getByText(/The note of 1 repository waits: the gist holds a version/u),
    ).toBeTruthy();
  });
});

describe('a damaged gist', () => {
  it('tries again, or deletes the gist and turns sync on again', async () => {
    const error = { code: 'incomplete', messageKey: 'errors.gist.incomplete', at: AT } as const;
    const damaged = gistOn({ phase: 'error', lastError: error });
    const failed = { status: 'failed', error, disabled: false };
    const seen = playGistBackground(damaged, (message) => {
      switch (message.type) {
        case 'gist/syncNow':
          return { outcome: failed, status: damaged };
        case 'gist/deleteGist':
          return { status: gistStatus() };
        default:
          return { outcome: SYNCED_OUTCOME, status: gistOn() };
      }
    });
    renderIn('he', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);

    const alert = await screen.findByRole('region', { name: 'הסנכרון עצר' });
    fireEvent.click(within(alert).getByRole('button', { name: 'לנסות שוב' }));
    await vi.waitFor(() => {
      expect(seen).toHaveBeenCalledWith({ type: 'gist/syncNow', payload: {} });
    });
    const reset = await screen.findByRole('button', { name: 'מחיקה והפעלה מחדש' });
    await vi.waitFor(() => {
      expect(reset).toHaveProperty('disabled', false);
    });
    fireEvent.click(reset);
    // UI review M1: the same confirmation as the menu's "Delete the gist".
    const dialog = screen.getByRole('alertdialog', { name: 'למחוק את ה-Gist מ-GitHub?' });
    expect(seen).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'gist/deleteGist' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'מחיקה' }));

    // Then step 3, with its acknowledgement to tick again: nothing turns on by itself.
    const step = await screen.findByRole('heading', { name: 'שלב 3: לפני שמפעילים' });
    // The focus moves in an effect after the step renders, so the check waits for it.
    await vi.waitFor(() => {
      expect(document.activeElement).toBe(step);
    });
    expect(seen).toHaveBeenCalledWith({ type: 'gist/deleteGist', payload: { confirmed: true } });
    expect(seen).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'gist/enable' }));
    expect(screen.getByRole('checkbox', { name: 'הבנתי ש-Gist סודי זה לא פרטי' })).toHaveProperty(
      'checked',
      false,
    );
  });

  it('keeps a failed re-enable in step 3, with its reason', async () => {
    const permission = {
      code: 'permission',
      messageKey: 'errors.gist.permission',
      at: AT,
    } as const;
    playBackground((message) =>
      message.type === 'gist/status'
        ? { status: gistStatus() }
        : {
            outcome: { status: 'failed', error: permission, disabled: true },
            status: gistStatus(),
          },
    );
    renderIn('en', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Next' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /a secret gist is not private/u }));
    fireEvent.click(screen.getByRole('button', { name: 'Turn on and check now' }));

    expect((await screen.findByRole('alert')).textContent).toContain('Gists: Read and write');
    expect(screen.getByRole('heading', { name: 'Step 3: before you turn it on' })).toBeTruthy();
  });
});

describe('a stopped deletion whose numbers changed (UI review M3)', () => {
  it('says the numbers changed and asks again', async () => {
    const error = {
      code: 'mass-delete',
      messageKey: 'errors.gist.confirmChanged',
      at: AT,
    } as const;
    background(gistOn({ phase: 'error', lastError: error, massDelete: MASS }));
    renderIn('en', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);

    const alert = await screen.findByRole('region', { name: 'This sync would delete 63 items' });

    expect(within(alert).getByRole('alert').textContent).toBe(en['errors.gist.confirmChanged']);
    expect(within(alert).getByRole('button', { name: 'Delete and continue' })).toBeTruthy();
  });
});
