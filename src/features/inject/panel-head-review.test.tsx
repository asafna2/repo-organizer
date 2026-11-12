// The code and security reviews of 2026-11-12 on the panel's head (D59). M1: the details toggle
// stays while the details are open, whatever the state says when it lands, so the details can
// always be closed and the focus is never lost, and there is never a second "Save in extension".
// M2: the in-library look after a save is a guess that the next answer replaces. L2: Hide keeps its
// place (and its focus) when the head changes its actions. R5-L1: "Edit in dashboard" in the
// closed head opens nothing from a host the person cannot see. L8: a failed save or open says why.
import { act, fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  fakeSend,
  libraryStateOf,
  plain,
  renderInFrame,
  type SendMock,
} from '../../../tests/support/inject-ui';
import { en } from '@/shared/i18n/en';
import type { LibraryState } from '@/shared/messaging/protocol-inject';
import { RepoPagePanel } from './RepoPagePanel';

const FULL_NAME = 'example-org/toolkit';

interface Late {
  readonly send: SendMock;
  /** Answers the pending `annotations/state` with `state`. */
  readonly answer: (state: LibraryState) => Promise<void>;
}

/** A background whose first library state answers only when the test says so. */
function lateState(answers: Readonly<Record<string, unknown>>): Late {
  let release: (state: LibraryState) => void = () => undefined;
  const late = new Promise<LibraryState>((resolve) => {
    release = resolve;
  });
  const base = fakeSend(answers);
  const send: SendMock = vi.fn(async (type: string, payload: unknown) =>
    type === 'annotations/state' ? { success: true, data: await late } : base(type, payload),
  );
  return {
    send,
    answer: async (state) => {
      await act(async () => {
        release(state);
        await late;
      });
    },
  };
}

function panel(send: SendMock, options: { readonly visible?: boolean } = {}) {
  const onChanged = vi.fn();
  renderInFrame(<RepoPagePanel fullName={FULL_NAME} onHide={vi.fn()} onChanged={onChanged} />, {
    send,
    visible: options.visible ?? true,
  });
  return { onChanged };
}

function head(): HTMLElement {
  const element = document.querySelector<HTMLElement>('.ro-panel-head');
  if (element === null) {
    throw new Error('The panel has no head.');
  }
  return element;
}

function headButtons(): readonly string[] {
  return within(head())
    .getAllByRole('button')
    .map((button) => plain(button.textContent));
}

describe('the details toggle while the details are open (M1)', () => {
  it('stays, with its focus, when the state says "not in the library" after the click', async () => {
    const late = lateState({ 'annotations/get': { annotation: null }, 'links/listByOwner': {} });
    panel(late.send);
    const toggle = screen.getByRole('button', { name: 'Show details' });
    fireEvent.click(toggle);
    await screen.findByText("This repo isn't in your library.");
    toggle.focus();

    await late.answer(libraryStateOf({ inLibrary: false }));

    expect(headButtons()).toEqual(['Hide details', '']);
    expect(document.activeElement).toBe(toggle);
    expect(screen.getAllByRole('button', { name: 'Save in extension' })).toHaveLength(1);
    fireEvent.click(toggle);
    expect(headButtons()).toEqual(['Save in extension', '']);
  });

  it('closes details that could not be read', async () => {
    panel(fakeSend({ 'annotations/state': libraryStateOf() }));
    fireEvent.click(await screen.findByRole('button', { name: 'Show details' }));
    await vi.waitFor(() => {
      expect(document.querySelector('.ro-panel-body > .ro-error')).not.toBeNull();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Hide details' }));

    expect(document.querySelector('.ro-panel-body')).toBeNull();
  });
});

describe('the head after a save (M2)', () => {
  it('follows the answer that comes after the save, even when it says "not in the library"', async () => {
    let saves = 0;
    const send: SendMock = vi.fn((type: string) => {
      saves += type === 'saved/add' ? 1 : 0;
      const answers: Readonly<Record<string, unknown>> = {
        // The background answers "not in the library" even after the save (a renamed repo).
        'annotations/state': libraryStateOf({ inLibrary: false }),
        'annotations/get': { annotation: null },
        'links/listByOwner': { links: [] },
        'saved/add': { status: 'exists', repoId: 10 },
      };
      return Promise.resolve({ success: true, data: answers[type] });
    });
    panel(send);

    fireEvent.click(await screen.findByRole('button', { name: 'Save in extension' }));

    await vi.waitFor(() => {
      expect(saves).toBe(1);
      expect(send.mock.calls.filter(([type]) => type === 'annotations/state')).toHaveLength(2);
    });
    await vi.waitFor(() => {
      expect(plain(head().textContent)).toContain('Not in your library');
    });
    expect(head().querySelector("[data-state='active']")).toBeNull();
  });
});

describe('Hide while the head changes its actions (L2)', () => {
  it('keeps the same button, and the focus on it', async () => {
    const late = lateState({});
    panel(late.send);
    const hide = screen.getByRole('button', { name: en['inject.hide'] });
    hide.focus();

    await late.answer(libraryStateOf({ inLibrary: false }));

    expect(headButtons()).toEqual(['Save in extension', '']);
    expect(screen.getByRole('button', { name: en['inject.hide'] })).toBe(hide);
    expect(document.activeElement).toBe(hide);
  });
});

describe('Edit in dashboard in the closed head (R5-L1, L8)', () => {
  it('opens nothing from a host the person cannot see, and says why', async () => {
    const send = fakeSend({ 'annotations/state': libraryStateOf(), 'dashboard/open': {} });
    panel(send, { visible: false });

    fireEvent.click(await screen.findByRole('button', { name: 'Edit in dashboard' }));

    expect(await screen.findByText(en['errors.inject.hiddenHost'])).toBeTruthy();
    expect(send.mock.calls.map(([type]) => type)).not.toContain('dashboard/open');
    expect(send).toHaveBeenCalledWith('inject/diagnostic', {
      surface: 'repo-page',
      reason: 'hidden-host',
      anchor: 'host',
      property: 'opacity',
    });
  });

  it('says why the dashboard did not open', async () => {
    panel(fakeSend({ 'annotations/state': libraryStateOf() }));

    fireEvent.click(await screen.findByRole('button', { name: 'Edit in dashboard' }));

    expect(await screen.findByText(en['errors.messaging.failed'])).toBeTruthy();
  });
});

describe('a save from the head that fails (L8)', () => {
  it('says why under the head and keeps Save in extension', async () => {
    const send = fakeSend({ 'annotations/state': libraryStateOf({ inLibrary: false }) });
    panel(send);

    fireEvent.click(await screen.findByRole('button', { name: 'Save in extension' }));

    expect(await screen.findByText(en['errors.messaging.failed'])).toBeTruthy();
    expect(headButtons()).toEqual(['Save in extension', '']);
    expect(document.querySelector('.ro-panel-body')).toBeNull();
  });
});
