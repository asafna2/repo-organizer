// The panel note autosaves about a second after the typing stops, keeps the Save button for an
// immediate save, flushes on leaving, and never lets a late answer touch newer typing.
import { act, fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  fakeSend,
  renderInFrame,
  summaryOf,
  type SendMock,
} from '../../../tests/support/inject-ui';
import { NOTE_AUTOSAVE_DELAY_MS } from './note-autosave';
import { RepoPageNote } from './RepoPageNote';

const FULL_NAME = 'example-org/toolkit';
const DETAIL = { ...summaryOf(), note: 'Stored' };
const ANSWERS = { 'annotations/update': { annotation: DETAIL } };

function updates(send: SendMock): readonly unknown[] {
  return send.mock.calls.filter(([type]) => type === 'annotations/update').map(([, body]) => body);
}

function note(options: Parameters<typeof renderInFrame>[1] = {}) {
  const onDetail = vi.fn();
  const view = renderInFrame(
    <RepoPageNote fullName={FULL_NAME} note="Stored" onDetail={onDetail} />,
    { send: fakeSend(ANSWERS), ...options },
  );
  return { ...view, onDetail };
}

function field(): HTMLElement {
  return screen.getByRole('textbox', { name: 'Note on this repo' });
}

function type(value: string): void {
  fireEvent.change(field(), { target: { value } });
}

async function pass(ms = NOTE_AUTOSAVE_DELAY_MS): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('RepoPageNote autosave', () => {
  it('saves about a second after the typing stops and says so', async () => {
    const { send, onDetail } = note();

    type('New text');
    await pass(NOTE_AUTOSAVE_DELAY_MS - 1);
    expect(updates(send)).toEqual([]);
    await pass(1);

    expect(updates(send)).toEqual([{ fullName: FULL_NAME, note: 'New text' }]);
    expect(onDetail).toHaveBeenCalledWith(DETAIL);
    expect(screen.getByText('Saved')).toBeTruthy();
  });

  it('never autosaves a blank draft, and blank still needs the button', async () => {
    const { send } = note();

    type('   ');
    await pass();

    expect(updates(send)).toEqual([]);
    expect(screen.queryByText(/open the repository in the dashboard/u)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText(/open the repository in the dashboard/u)).toBeTruthy();
    expect(updates(send)).toEqual([]);
  });

  it('sends nothing when the text is unchanged', async () => {
    const { send } = note();

    type('Stored again');
    type('Stored');
    await pass();

    expect(updates(send)).toEqual([]);
  });

  it('does not autosave a change a page script made', async () => {
    const { send, unmount } = note({ trusted: false });

    type('From the page');
    await pass();
    unmount();
    await pass();

    expect(updates(send)).toEqual([]);
  });

  it('keeps the button for an immediate save, without a second write', async () => {
    const { send, services } = note();

    type('Right now');
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await pass();

    expect(updates(send)).toHaveLength(1);
    expect(services.drafts.get(FULL_NAME)).toBeUndefined();
  });

  it('flushes a pending change on unmount', async () => {
    const { send, unmount } = note();

    type('Leaving the panel');
    unmount();
    await pass(0);

    expect(updates(send)).toEqual([{ fullName: FULL_NAME, note: 'Leaving the panel' }]);
  });

  it('flushes a pending change on pagehide', async () => {
    const { send } = note();

    type('Leaving the page');
    window.dispatchEvent(new Event('pagehide'));
    await pass(0);

    expect(updates(send)).toEqual([{ fullName: FULL_NAME, note: 'Leaving the page' }]);
  });

  it('ignores a pagehide a page script dispatched', async () => {
    const { send } = note({
      services: { trust: (event) => event.type !== 'pagehide' },
    });

    type('Still typing');
    window.dispatchEvent(new Event('pagehide'));
    await pass(0);

    expect(updates(send)).toEqual([]);
  });

  it('does not flush a blank draft on leaving', async () => {
    const { send, unmount } = note();

    type('  ');
    window.dispatchEvent(new Event('pagehide'));
    unmount();
    await pass(0);

    expect(updates(send)).toEqual([]);
  });

  it('shows the error of a refused save and keeps the draft', async () => {
    const send: SendMock = vi.fn(() =>
      Promise.resolve({ success: false, error: 'errors.inject.busy' }),
    );
    const { services } = note({ send });

    type('Too fast');
    await pass();

    expect(screen.getByText(/Too many changes from github.com/u)).toBeTruthy();
    expect(field()).toHaveProperty('value', 'Too fast');
    expect(services.drafts.get(FULL_NAME)).toBe('Too fast');
  });

  it('lets a late answer change neither the newer text, its draft nor its state', async () => {
    let answer: (value: unknown) => void = () => undefined;
    const send: SendMock = vi.fn(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    const { services } = note({ send });
    type('First');
    await pass();

    type('First and more');
    await act(async () => {
      answer({ success: true, data: ANSWERS['annotations/update'] });
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(field()).toHaveProperty('value', 'First and more');
    expect(screen.queryByText('Saved')).toBeNull();
    expect(services.drafts.get(FULL_NAME)).toBe('First and more');
  });
});
