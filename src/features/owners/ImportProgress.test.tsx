import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { playBackground } from '../../../tests/support/background';
import { named } from '../../../tests/support/inject-ui';
import { renderIn } from '../../../tests/support/ui';
import { en } from '@/shared/i18n/en';
import type { ImportStatusView } from '@/shared/messaging/protocol-owners';
import { IMPORT_POLL_MS, ImportProgress } from './ImportProgress';

// UI review L3: the card of an owner import, the one running on the route or an earlier one. The
// earlier one has no way to start another import from it, so it offers none (the picker is right
// below); a double click on Undo sends one undo; and a status read still out skips the next tick
// instead of overlapping it, so answers cannot land out of order.

const LOGIN = 'example-team';
const NOW = Date.parse('2026-11-03T10:10:00.000Z');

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

beforeEach(() => {
  fakeBrowser.reset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('ImportProgress', () => {
  it('offers "Import more" only with a way to start one', () => {
    playBackground(() => 'errors.messaging.unsupported');
    const again = { name: named(`Import more from ${LOGIN}`) };
    const view = renderIn('en', <ImportProgress login={LOGIN} initial={status()} now={NOW} />);

    expect(screen.queryByRole('button', again)).toBeNull();

    view.unmount();
    renderIn('en', <ImportProgress login={LOGIN} initial={status()} now={NOW} onAgain={vi.fn()} />);
    expect(screen.getByRole('button', again)).toBeTruthy();
  });

  it('sends one undo for a double click', async () => {
    const undone = status({
      state: 'undone',
      canUndo: false,
      undoneAt: '2026-11-03T10:05:00.000Z',
    });
    const seen = playBackground((message) =>
      message.type === 'owner/undoImport' ? { status: undone } : 'errors.messaging.unsupported',
    );
    renderIn('en', <ImportProgress login={LOGIN} initial={status()} now={NOW} />);
    const undo = screen.getByRole('button', { name: en['ownerImport.undo'] });

    fireEvent.click(undo);
    fireEvent.click(undo);

    expect(await screen.findByText(en['ownerImport.state.undone'])).toBeTruthy();
    expect(seen.mock.calls.filter(([message]) => message.type === 'owner/undoImport')).toHaveLength(
      1,
    );
  });

  it('skips a status read while the one before is still out', async () => {
    vi.useFakeTimers();
    let reads = 0;
    fakeBrowser.runtime.onMessage.addListener(() => {
      reads += 1;
      // Never answered: the read stays out.
      return true;
    });
    const running = status({ state: 'running', canUndo: false });
    renderIn('en', <ImportProgress login={LOGIN} initial={running} now={NOW} />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(IMPORT_POLL_MS * 4);
    });

    expect(reads).toBe(1);
  });
});
