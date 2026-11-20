// UI review H1: the sync section follows the background live. A run that started on its own ends,
// and "Sync now" turns usable again; a background run's new conflict copies show without a reload;
// the page asks again when it becomes visible.
import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { playBackground } from '../../../tests/support/background';
import { gistOn } from '../../../tests/support/gist-ui';
import { renderIn } from '../../../tests/support/ui';
import { getDb } from '@/shared/db/db';
import type { GistStatusView } from '@/shared/messaging/protocol-gist';
import { INITIAL_GIST_STATE, saveGistState } from '@/features/gist-sync/gist-state-store';
import { GistSyncSection } from './GistSyncSection';

const NOW = Date.parse('2026-11-19T12:00:00.000Z');

beforeEach(async () => {
  fakeBrowser.reset();
  await getDb().gistState.clear();
});

/** Answers gist/status with the current value of `state`. */
function background(state: { current: GistStatusView }) {
  return playBackground((message) =>
    message.type === 'gist/status' ? { status: state.current } : 'errors.messaging.unsupported',
  );
}

describe('the live sync state (UI review H1)', () => {
  it('turns "Sync now" usable again when a background run ends', async () => {
    const state = { current: gistOn({ phase: 'running' }) };
    background(state);
    renderIn('en', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);
    const syncNow = await screen.findByRole('button', { name: 'Sync now' });
    expect(syncNow).toHaveProperty('disabled', true);

    state.current = gistOn();
    await saveGistState(getDb(), { ...INITIAL_GIST_STATE, enabled: true, phase: 'idle' });

    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Sync now' })).toHaveProperty('disabled', false);
    });
  });

  it('shows the conflict copies a background run left, without a reload', async () => {
    const state = { current: gistOn() };
    background(state);
    renderIn('en', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);
    await screen.findByRole('button', { name: 'Sync now' });

    state.current = gistOn({ conflicts: 3 });
    await saveGistState(getDb(), { ...INITIAL_GIST_STATE, enabled: true, phase: 'idle' });

    expect(await screen.findByText('3 notes to review')).toBeTruthy();
  });

  it('asks again when the page becomes visible', async () => {
    const state = { current: gistOn() };
    const seen = background(state);
    renderIn('en', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);
    await screen.findByRole('button', { name: 'Sync now' });
    const before = seen.mock.calls.length;

    fireEvent(document, new Event('visibilitychange'));

    await vi.waitFor(() => {
      expect(seen.mock.calls.length).toBeGreaterThan(before);
    });
  });

  it('catches a write that lands before the first live read (re-review N1)', async () => {
    let asks = 0;
    playBackground((message) => {
      if (message.type !== 'gist/status') {
        return 'errors.messaging.unsupported';
      }
      asks += 1;
      // The first ask answers the state from before the write; any later ask, the new one.
      return { status: asks === 1 ? gistOn({ phase: 'running' }) : gistOn() };
    });
    renderIn('en', <GistSyncSection now={NOW} onNavigate={vi.fn()} />);

    await vi.waitFor(() => {
      expect(screen.getByRole('button', { name: 'Sync now' })).toHaveProperty('disabled', false);
    });
  });
});
