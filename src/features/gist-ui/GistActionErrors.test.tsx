// UI review H2 and M2: each action's failure is shown where that action lives (the status row,
// the stopped deletion, the damaged gist), never swallowed and never in a dialog opened later;
// while one action runs, every action that would conflict with it is disabled.
import { fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { playBackground, playGistBackground } from '../../../tests/support/background';
import { gistOn } from '../../../tests/support/gist-ui';
import { renderIn } from '../../../tests/support/ui';
import { en } from '@/shared/i18n/en';
import type { GistStatusView } from '@/shared/messaging/protocol-gist';
import { getDb } from '@/shared/db/db';
import { INITIAL_GIST_STATE, saveGistState } from '@/features/gist-sync/gist-state-store';
import { GistSyncSection } from './GistSyncSection';

const NOW = Date.parse('2026-11-19T12:00:00.000Z');
const AT = '2026-11-19T11:59:00.000Z';
const BUSY = { outcome: { status: 'busy' }, status: gistOn() };

beforeEach(() => {
  fakeBrowser.reset();
});

function background(status: GistStatusView, answers: Readonly<Record<string, unknown>>) {
  return playGistBackground(
    status,
    (message) => answers[message.type] ?? 'errors.messaging.unsupported',
  );
}

const render = () => renderIn('en', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);

describe('failures of actions (UI review H2)', () => {
  it('says next to the status row why "Sync now" did not run', async () => {
    background(gistOn(), { 'gist/syncNow': BUSY });
    render();

    fireEvent.click(await screen.findByRole('button', { name: 'Sync now' }));

    expect((await screen.findByRole('alert')).textContent).toBe(en['errors.gist.busy']);
  });

  it('says why "Turn off sync" failed', async () => {
    background(gistOn(), { 'gist/disable': 'errors.messaging.unavailable' });
    render();

    fireEvent.click(await screen.findByRole('button', { name: 'More actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Turn off sync' }));

    expect((await screen.findByRole('alert')).textContent).toBe(en['errors.messaging.unavailable']);
  });

  it('says inside the stopped deletion why its confirmation failed', async () => {
    const massDelete = { counts: { notes: 60 }, token: 't-1', at: AT };
    background(gistOn({ massDelete }), {
      'gist/confirmMassDelete': 'errors.messaging.unavailable',
    });
    render();

    const alert = await screen.findByRole('region', { name: 'This sync would delete 60 items' });
    fireEvent.click(within(alert).getByRole('button', { name: 'Delete and continue' }));

    expect((await within(alert).findByRole('alert')).textContent).toBe(
      en['errors.messaging.unavailable'],
    );
  });

  it('says inside the damaged gist why "Try again" failed', async () => {
    const error = { code: 'incomplete', messageKey: 'errors.gist.incomplete', at: AT } as const;
    const damaged = gistOn({ phase: 'error', lastError: error });
    background(damaged, { 'gist/syncNow': { ...BUSY, status: damaged } });
    render();

    const alert = await screen.findByRole('region', { name: 'Sync stopped' });
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }));

    expect((await within(alert).findByRole('alert')).textContent).toBe(en['errors.gist.busy']);
  });
});

describe('an error of the status row that no longer holds (re-review N2)', () => {
  /** The background's state, which the test moves on: a later state is a newer, good sync. */
  function liveBackground(): (next: GistStatusView) => void {
    let live = gistOn();
    playBackground((message) => {
      if (message.type === 'gist/status') {
        return { status: live };
      }
      return message.type === 'gist/syncNow' ? BUSY : 'errors.messaging.unsupported';
    });
    return (next) => {
      live = next;
    };
  }

  it('goes once a later live state shows a newer good sync', async () => {
    const moveOn = liveBackground();
    render();
    fireEvent.click(await screen.findByRole('button', { name: 'Sync now' }));
    expect((await screen.findByRole('alert')).textContent).toBe(en['errors.gist.busy']);

    moveOn(gistOn({ lastSyncedAt: '2026-11-19T11:59:00.000Z' }));
    await saveGistState(getDb(), { ...INITIAL_GIST_STATE, enabled: true, phase: 'idle' });

    await vi.waitFor(() => {
      expect(screen.queryByRole('alert')).toBeNull();
    });

    // And it stays gone when a later run starts.
    moveOn(gistOn({ phase: 'running', lastSyncedAt: '2026-11-19T11:59:00.000Z' }));
    await saveGistState(getDb(), { ...INITIAL_GIST_STATE, enabled: true, phase: 'running' });
    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Sync now' })).toHaveProperty('disabled', true);
    });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('stays while the live state shows no newer sync', async () => {
    liveBackground();
    render();
    fireEvent.click(await screen.findByRole('button', { name: 'Sync now' }));
    await screen.findByRole('alert');

    await saveGistState(getDb(), { ...INITIAL_GIST_STATE, enabled: true, phase: 'idle' });
    fireEvent(document, new Event('visibilitychange'));

    await new Promise((resolve) => {
      setTimeout(resolve, 100);
    });
    expect(screen.getByRole('alert').textContent).toBe(en['errors.gist.busy']);
  });
});

describe('actions in flight (UI review M2)', () => {
  it('disables every other action while one runs', async () => {
    const massDelete = { counts: { notes: 60 }, token: 't-1', at: AT };
    background(gistOn({ massDelete }), {
      'gist/confirmMassDelete': new Promise(() => undefined),
    });
    render();
    const alert = await screen.findByRole('region', { name: 'This sync would delete 60 items' });

    fireEvent.click(within(alert).getByRole('button', { name: 'Delete and continue' }));

    expect(screen.getByRole('button', { name: 'Sync now' })).toHaveProperty('disabled', true);
    // Re-review N5: the menu button waits through aria-disabled, so it keeps a focus it has.
    const more = screen.getByRole('button', { name: 'More actions' });
    expect(more.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(more);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(within(alert).getByRole('button', { name: 'Delete and continue' })).toHaveProperty(
      'disabled',
      true,
    );
  });

  it('keeps the focus on "More actions" while "Turn off sync" runs and fails (re-review N5)', async () => {
    let fail: (key: string) => void = () => undefined;
    background(gistOn(), {
      'gist/disable': new Promise((resolve) => {
        fail = resolve;
      }),
    });
    render();
    const more = await screen.findByRole('button', { name: 'More actions' });
    fireEvent.keyDown(more, { key: 'Enter' });
    fireEvent.click(screen.getByRole('menuitem', { name: 'Turn off sync' }));

    expect(document.activeElement).toBe(more);
    expect(more).toHaveProperty('disabled', false);
    expect(more.getAttribute('aria-disabled')).toBe('true');
    fireEvent.keyDown(more, { key: 'Enter' });
    expect(screen.queryByRole('menu')).toBeNull();

    fail('errors.messaging.unavailable');

    expect((await screen.findByRole('alert')).textContent).toBe(en['errors.messaging.unavailable']);
    expect(document.activeElement).toBe(more);
    expect(more.getAttribute('aria-disabled')).toBeNull();
  });

  it('never shows an earlier failure in a dialog opened later', async () => {
    background(gistOn(), { 'gist/syncNow': BUSY });
    render();
    fireEvent.click(await screen.findByRole('button', { name: 'Sync now' }));
    await screen.findByRole('alert');

    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete the gist' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Delete the gist from GitHub?' });

    expect(within(dialog).queryByRole('alert')).toBeNull();
  });
});
