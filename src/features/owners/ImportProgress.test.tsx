import { act, fireEvent, screen, waitFor } from '@testing-library/react';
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
const NOW_ISO = new Date(NOW).toISOString();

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
    fireEvent.click(screen.getByRole('button', { name: en['ownerImport.undoAsk'] }));
    const undo = screen.getByRole('button', { name: en['ownerImport.undo'] });

    fireEvent.click(undo);
    fireEvent.click(undo);

    expect(await screen.findByText(en['ownerImport.state.undone'])).toBeTruthy();
    expect(seen.mock.calls.filter(([message]) => message.type === 'owner/undoImport')).toHaveLength(
      1,
    );
  });

  // Data loss found in the user's testing (2026-11-08): "ביטול הייבוא" read as "cancel" and
  // undid the import at once. The button now says what it does, and a confirmation says what
  // goes; its other choice does nothing.
  it('asks before it undoes, says what goes, and keeping the import sends nothing', () => {
    const seen = playBackground(() => 'errors.messaging.unsupported');
    const counts = { starPending: 0, starDone: 2, starFailed: 0, saveDone: 36, skipped: 0 };
    renderIn('en', <ImportProgress login={LOGIN} initial={status({ counts })} now={NOW} />);

    fireEvent.click(screen.getByRole('button', { name: en['ownerImport.undoAsk'] }));

    const dialog = screen.getByRole('alertdialog', {
      name: named(`Undo the import from ${LOGIN}?`),
    });
    const text = dialog.textContent.replace(/[⁨⁩]/gu, '');
    expect(text).toContain(`36 repos you saved from ${LOGIN} will be removed.`);
    expect(text).toContain('The stars it added to 2 repos will be removed on GitHub.');
    expect(text).toContain(`The folder ${LOGIN} will be removed too, unless it has a note`);
    fireEvent.click(screen.getByRole('button', { name: en['ownerImport.undoKeep'] }));

    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(seen.mock.calls.filter(([message]) => message.type === 'owner/undoImport')).toEqual([]);
  });

  it('names an earlier import as earlier, with when it was made', () => {
    playBackground(() => 'errors.messaging.unsupported');
    renderIn('en', <ImportProgress login={LOGIN} initial={status()} now={NOW} earlier />);

    expect(
      screen.getByRole('heading', { name: named(`The earlier import from ${LOGIN}`) }),
    ).toBeTruthy();
    expect(screen.getByText(named('Made 10 minutes ago'))).toBeTruthy();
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

// Code review L9 (round 3): the confirmation starts on "Keep the import" and closes on Escape with
// nothing sent; once an undo is confirmed and the undo button leaves, the focus goes to the state
// line (which says "Undone"), never to the body.
describe('ImportProgress, the focus around the undo', () => {
  const keep = { name: en['ownerImport.undoKeep'] };

  it('starts on Keep, and Escape closes the confirmation without an undo', async () => {
    const seen = playBackground(() => 'errors.messaging.unsupported');
    renderIn('en', <ImportProgress login={LOGIN} initial={status()} now={NOW} />);
    const ask = screen.getByRole('button', { name: en['ownerImport.undoAsk'] });

    // A click focuses the button in a browser; jsdom needs it said.
    ask.focus();
    fireEvent.click(ask);
    expect(document.activeElement).toBe(screen.getByRole('button', keep));
    fireEvent.keyDown(screen.getByRole('button', keep), { key: 'Escape' });

    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });
    expect(document.activeElement).toBe(ask);
    expect(seen.mock.calls.filter(([message]) => message.type === 'owner/undoImport')).toEqual([]);
  });

  it('moves the focus to the state line once a confirmed undo took the button away', async () => {
    const undone = status({ state: 'undone', canUndo: false, undoneAt: NOW_ISO });
    playBackground((message) =>
      message.type === 'owner/undoImport' ? { status: undone } : 'errors.messaging.unsupported',
    );
    renderIn('en', <ImportProgress login={LOGIN} initial={status()} now={NOW} />);
    const ask = screen.getByRole('button', { name: en['ownerImport.undoAsk'] });
    ask.focus();
    fireEvent.click(ask);

    fireEvent.click(screen.getByRole('button', { name: en['ownerImport.undo'] }));

    expect(await screen.findByText(en['ownerImport.state.undone'])).toBeTruthy();
    await waitFor(() => {
      expect(document.activeElement).toBe(screen.getByRole('status'));
    });
  });
});
