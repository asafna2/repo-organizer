// The user's try-out (2026-11-16): after a rebuild Chrome still ran the old background, whose
// answer to annotations/state the new content script refused, and the head stayed empty with no
// word of why. A failed state answer is now asked once more, and if that one fails too the
// panel's status line says why, instead of an empty head. An answer of the wrong shape means the
// background and the page are not the same version of the extension (content-send.ts).
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { en } from '@/shared/i18n/en';
import { libraryStateOf, renderInFrame, type SendMock } from '../../../tests/support/inject-ui';
import { RepoPagePanel } from './RepoPagePanel';

const FULL_NAME = 'example-org/toolkit';
const LONG = { timeout: 3000 };

/** Answers annotations/state with each of `answers` in turn, the last one from then on. */
function stateAnswers(...answers: readonly unknown[]): SendMock {
  let asked = 0;
  return vi.fn((type: string) => {
    if (type !== 'annotations/state') {
      return Promise.resolve({ success: false, error: 'errors.messaging.failed' });
    }
    const answer = answers[Math.min(asked, answers.length - 1)];
    asked += 1;
    return Promise.resolve(answer);
  });
}

function statesAsked(send: SendMock): number {
  return send.mock.calls.filter(([type]) => type === 'annotations/state').length;
}

function status(): string {
  return document.querySelector('.ro-status')?.textContent ?? '';
}

function renderPanel(send: SendMock) {
  renderInFrame(<RepoPagePanel fullName={FULL_NAME} onHide={vi.fn()} onChanged={vi.fn()} />, {
    send,
  });
}

const OUTDATED = { success: false, error: 'errors.messaging.outdated' };
const IN_LIBRARY = { success: true, data: libraryStateOf({ inLibrary: true }) };

describe('a state answer that failed', () => {
  it('is asked once more, and the head shows the answer that came', async () => {
    const send = stateAnswers(
      { success: false, error: 'errors.messaging.unavailable' },
      IN_LIBRARY,
    );
    renderPanel(send);

    expect(await screen.findByText('In your library', {}, LONG)).toBeTruthy();
    expect(statesAsked(send)).toBe(2);
    expect(status()).toBe('');
  });

  it('says why in the status line when the second answer fails too, and asks no more', async () => {
    const send = stateAnswers(OUTDATED);
    renderPanel(send);

    await vi.waitFor(() => {
      expect(status()).toBe(en['errors.messaging.outdated']);
    }, LONG);
    await new Promise((resolve) => setTimeout(resolve, 1200));
    expect(statesAsked(send)).toBe(2);
    expect(screen.getByRole('button', { name: 'Show details' })).toBeTruthy();
  });

  // Security review R5-L4 (D59): a state the budget of the tab refused keeps the box of a plain
  // panel, so it says nothing in the status line, and asking again in the same minute is no use.
  it('stays quiet and is not asked again when the budget of the tab refused it', async () => {
    const send = stateAnswers({ success: false, error: 'errors.inject.busy' });
    renderPanel(send);

    await vi.waitFor(() => {
      expect(statesAsked(send)).toBe(1);
    });
    await new Promise((resolve) => setTimeout(resolve, 1200));
    expect(statesAsked(send)).toBe(1);
    expect(status()).toBe('');
  });
});
