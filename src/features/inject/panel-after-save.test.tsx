// D65 (2026-12-30): once "Save in extension" saved the repository, the details open with the tag
// field ready (panel-head.test.tsx). The field takes the focus only when the focus is lost or
// still in the panel, never from where the person went while the details came. The review of D65:
// details closed and opened again before the answer of the save came open plain, without the tag
// field, as "Show details" opens them.
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  libraryStateOf,
  renderInFrame,
  summaryOf,
  type SendMock,
} from '../../../tests/support/inject-ui';
import { RepoPagePanel } from './RepoPagePanel';

const FULL_NAME = 'example-org/toolkit';
const DETAIL = { ...summaryOf({ tags: [] }), note: 'A note on the toolkit.' };
const TAG_FIELD = { name: 'Find or create a tag' } as const;
const NOTE_FIELD = { name: 'Note on this repo' } as const;

interface Gate {
  readonly promise: Promise<void>;
  readonly open: () => void;
}

/** A promise that waits until `open` is called. */
function gate(): Gate {
  let open: () => void = () => undefined;
  const promise = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { promise, open: () => open() };
}

/**
 * A background where the repository is outside the library until `saved/add`; its n-th answer to
 * `annotations/get` waits for the n-th of `gates`, if any.
 */
function savingBackground(gates: readonly Gate[]): SendMock {
  let saved = false;
  let asked = 0;
  return vi.fn(async (type: string) => {
    saved = saved || type === 'saved/add';
    if (type === 'annotations/get') {
      asked += 1;
      await gates[asked - 1]?.promise;
    }
    const answers: Readonly<Record<string, unknown>> = {
      'annotations/state': libraryStateOf({ inLibrary: saved }),
      'annotations/get': { annotation: saved ? DETAIL : null },
      'links/listByOwner': { links: [] },
      'saved/add': { status: 'saved', repoId: 10 },
      'tags/search': { tags: [] },
    };
    return { success: true, data: answers[type] };
  });
}

function renderPanel(send: SendMock): void {
  renderInFrame(<RepoPagePanel fullName={FULL_NAME} onHide={vi.fn()} onChanged={vi.fn()} />, {
    send,
  });
}

/** Time for the effects of the last render to run, had they anything to do. */
async function settle(): Promise<void> {
  await new Promise<void>((resolve) => {
    setTimeout(resolve, 50);
  });
}

function asked(send: SendMock, type: string): number {
  return send.mock.calls.filter(([sent]) => sent === type).length;
}

describe('the details after Save in extension', () => {
  it('keeps the focus where the person went while the details came', async () => {
    const details = gate();
    renderPanel(savingBackground([details]));
    const elsewhere = document.createElement('input');
    elsewhere.setAttribute('aria-label', 'Search GitHub');
    document.body.append(elsewhere);

    fireEvent.click(await screen.findByRole('button', { name: 'Save in extension' }));
    await screen.findByRole('button', { name: 'Hide details' });
    elsewhere.focus();
    details.open();
    await screen.findByRole('textbox', TAG_FIELD);
    // The field would take the focus in an effect after its render: give it the time to.
    await settle();

    expect(document.activeElement).toBe(elsewhere);
    elsewhere.remove();
  });

  it('opens plain details when they were closed and opened again before the answer came', async () => {
    const [first, second] = [gate(), gate()];
    const send = savingBackground([first, second]);
    renderPanel(send);

    fireEvent.click(await screen.findByRole('button', { name: 'Save in extension' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Hide details' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Show details' }));
    await vi.waitFor(() => {
      expect(asked(send, 'annotations/get')).toBe(2);
    });
    first.open();

    expect(await screen.findByRole('textbox', NOTE_FIELD)).toBeTruthy();
    expect(screen.queryByRole('textbox', TAG_FIELD)).toBeNull();
    second.open();
    await settle();
    expect(screen.queryByRole('textbox', TAG_FIELD)).toBeNull();
  });
});
