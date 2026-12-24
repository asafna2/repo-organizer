// D59 (try-out 2026-11-12, the user's choice): the head of a repository page's panel says at once
// what the library holds. In the library: the state chip, the folders and the tags in one row (at
// most four, then "+N"), "Edit in dashboard", "Show details" and Hide. D60 (2026-11-13): the note
// has a row of its own under the head (RepoNoteRow.test.tsx), so the head no longer says "Has a
// note"; editing the note still waits for "Show details". Outside the library: "Not in your
// library", "Save in extension" (behind the visibility gate) and Hide, with no details; once
// saved, the head turns to the library's and the details open at once. While the state is
// unknown, the head keeps the details toggle, so a refused or late state never locks the details
// away.
import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  fakeSend,
  libraryStateOf,
  plain,
  renderInFrame,
  summaryOf,
  summaryStateOf,
  type SendMock,
} from '../../../tests/support/inject-ui';
import type { LibraryState } from '@/shared/messaging/protocol-inject';
import { RepoPagePanel } from './RepoPagePanel';

const FULL_NAME = 'example-org/toolkit';
const NOTE = 'A private note that waits for the click.';
const SELF_HOSTED = { id: 't1', name: 'self-hosted', color: 'mint' } as const;
const ORGANIZED = libraryStateOf({
  summary: summaryStateOf({
    items: [
      { kind: 'folder', id: 'f1', name: 'Research' },
      { kind: 'tag', ...SELF_HOSTED },
    ],
    noteStart: NOTE,
  }),
});
const DETAIL = { ...summaryOf({ tags: [SELF_HOSTED] }), note: NOTE };

function panelWith(state: LibraryState, send?: SendMock, trusted = true) {
  const sender =
    send ??
    fakeSend({
      'annotations/state': state,
      'annotations/get': { annotation: DETAIL },
      'links/listByOwner': { links: [] },
      'dashboard/open': { opened: true },
    });
  const onChanged = vi.fn();
  renderInFrame(<RepoPagePanel fullName={FULL_NAME} onHide={vi.fn()} onChanged={onChanged} />, {
    send: sender,
    trusted,
  });
  return { send: sender, onChanged };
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

function typesSent(send: SendMock): readonly string[] {
  return send.mock.calls.map(([type]) => type);
}

describe('the head of a repository in the library', () => {
  it('shows the state chip, the folders and the tags at once, and the note in its own row', async () => {
    const { send } = panelWith(ORGANIZED);

    await vi.waitFor(() => {
      expect(plain(head().textContent)).toContain('Research');
    });
    const text = plain(head().textContent);
    expect(text).toContain('In your library');
    expect(text).toContain('self-hosted');
    expect(text).not.toContain('Has a note');
    expect(text).not.toContain(NOTE);
    expect(plain(head().nextElementSibling?.textContent)).toContain(NOTE);
    expect(headButtons()).toEqual(['Edit in dashboard', 'Show details', '']);
    expect(typesSent(send)).toEqual(['annotations/state']);
  });

  it('draws the state as the active chip, and the folders and tags in one summary', async () => {
    panelWith(ORGANIZED);

    const chip = await vi.waitFor(() => {
      const found = head().querySelector("[data-state='active']");
      expect(found).not.toBeNull();
      return found;
    });
    expect(plain(chip?.textContent)).toBe('In your library');
    const summary = head().querySelector('.ro-summary');
    expect(summary?.getAttribute('role')).toBe('group');
    expect(summary?.getAttribute('aria-label')).toBe('Folders and tags');
    expect(plain(summary?.textContent)).toBe('Folder: Researchself-hosted');
    expect(head().querySelector('.ro-note-flag')).toBeNull();
  });

  // Code review M4: the row is cut at its end, so "+N" sits outside the names that may be cut and
  // stays whole whatever the width.
  it('keeps "+N" out of the names that may be cut', async () => {
    panelWith(
      libraryStateOf({ summary: { ...(ORGANIZED.summary ?? summaryStateOf()), moreCount: 3 } }),
    );

    const summary = await vi.waitFor(() => {
      const found = head().querySelector('.ro-summary');
      expect(found).not.toBeNull();
      return found;
    });
    expect(summary?.firstElementChild?.classList.contains('ro-summary-items')).toBe(true);
    expect(summary?.querySelector('.ro-summary-items')?.childElementCount).toBe(2);
    expect(summary?.querySelector('.ro-summary-items .ro-more')).toBeNull();
    expect(summary?.lastElementChild?.classList.contains('ro-more')).toBe(true);
  });

  // Security review R5-M1: the answer names only the items the head draws; "+N" counts the rest
  // and names none of them, not even in a tooltip.
  it('shows the items of the answer and says how many more, without naming them', async () => {
    const tags = ['a', 'b', 'c'].map((name) => ({
      kind: 'tag' as const,
      id: name,
      name,
      color: null,
    }));
    panelWith(
      libraryStateOf({
        summary: summaryStateOf({
          items: [{ kind: 'folder', id: 'f1', name: 'Research' }, ...tags],
          moreCount: 2,
        }),
      }),
    );

    const more = await screen.findByText('+2');
    expect(head().querySelectorAll('.ro-summary .ro-tag')).toHaveLength(3);
    expect(more.getAttribute('aria-hidden')).toBe('true');
    expect(plain(more.parentElement?.textContent)).toBe('+22 more');
    expect(head().querySelector('[title]')).toBeNull();
  });

  it('opens the repository in the dashboard from Edit in dashboard, on a trusted click only', async () => {
    const trusted = panelWith(ORGANIZED);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit in dashboard' }));
    expect(trusted.send).toHaveBeenCalledWith('dashboard/open', { route: `#/repo/${FULL_NAME}` });
  });

  it('ignores a synthetic click on Edit in dashboard', async () => {
    const { send } = panelWith(ORGANIZED, undefined, false);
    fireEvent.click(await screen.findByRole('button', { name: 'Edit in dashboard' }));
    await Promise.resolve();
    expect(typesSent(send)).not.toContain('dashboard/open');
  });

  it('opens the editor of the note only after Show details', async () => {
    panelWith(ORGANIZED);
    fireEvent.click(await screen.findByRole('button', { name: 'Show details' }));

    const field = await screen.findByRole('textbox', { name: 'Note on this repo' });
    expect(field).toHaveProperty('value', NOTE);
    expect(screen.getAllByRole('button', { name: 'Edit in dashboard' })).toHaveLength(1);
  });

  it('asks for the state again after a change in the details', async () => {
    const send = fakeSend({
      'annotations/state': ORGANIZED,
      'annotations/get': { annotation: DETAIL },
      'links/listByOwner': { links: [] },
      'annotations/update': { annotation: { ...DETAIL, note: 'Changed' } },
    });
    panelWith(ORGANIZED, send);
    fireEvent.click(await screen.findByRole('button', { name: 'Show details' }));
    fireEvent.change(await screen.findByRole('textbox', { name: 'Note on this repo' }), {
      target: { value: 'Changed' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await vi.waitFor(() => {
      expect(typesSent(send).filter((type) => type === 'annotations/state')).toHaveLength(2);
    });
  });
});

/** A background where the repository is outside the library until `saved/add`. */
function savingBackground(): SendMock {
  let saved = false;
  return vi.fn((type: string) => {
    saved = saved || type === 'saved/add';
    const answers: Readonly<Record<string, unknown>> = {
      'annotations/state': libraryStateOf({ inLibrary: saved }),
      'annotations/get': { annotation: saved ? DETAIL : null },
      'links/listByOwner': { links: [] },
      'saved/add': { status: 'saved', repoId: 10 },
    };
    return Promise.resolve({ success: true, data: answers[type] });
  });
}

describe('the head of a repository outside the library', () => {
  it('says so and offers Save in extension, with no details to show', async () => {
    const { send } = panelWith(libraryStateOf({ inLibrary: false }));

    await vi.waitFor(() => {
      expect(headButtons()).toEqual(['Save in extension', '']);
    });
    expect(plain(head().textContent)).toContain('Not in your library');
    expect(head().querySelector('.ro-summary')).toBeNull();
    expect(typesSent(send)).toEqual(['annotations/state']);
  });

  it('saves from the head, then turns to the library head with the details open', async () => {
    const send = savingBackground();
    const { onChanged } = panelWith(libraryStateOf({ inLibrary: false }), send);

    fireEvent.click(await screen.findByRole('button', { name: 'Save in extension' }));

    expect(await screen.findByRole('textbox', { name: 'Note on this repo' })).toBeTruthy();
    expect(send).toHaveBeenCalledWith('saved/add', { fullName: FULL_NAME });
    expect(onChanged).toHaveBeenCalled();
    // Hide takes the focus in an effect after the head renders, so a slow runner can see the
    // new head before the focus moves: wait for both.
    await vi.waitFor(() => {
      expect(headButtons()).toEqual(['Edit in dashboard', 'Hide details', '']);
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Hide details' }));
    });
  });

  it('ignores a synthetic click on Save in extension', async () => {
    const send = savingBackground();
    panelWith(libraryStateOf({ inLibrary: false }), send, false);

    fireEvent.click(await screen.findByRole('button', { name: 'Save in extension' }));
    await Promise.resolve();

    expect(typesSent(send)).not.toContain('saved/add');
  });
});

describe('the details that could not be read', () => {
  // Code review L8: the toggle of details that could not be read closes them (it said "Show
  // details" and read them again); showing them again asks once more.
  it('say why under the head, with a toggle that closes them', async () => {
    panelWith(ORGANIZED, fakeSend({ 'annotations/state': ORGANIZED }));

    fireEvent.click(await screen.findByRole('button', { name: 'Show details' }));

    const error = await vi.waitFor(() => {
      const found = document.querySelector('.ro-panel-body > .ro-error');
      expect(found).not.toBeNull();
      return found;
    });
    expect(plain(error?.textContent)).not.toBe('');
    expect(screen.queryByRole('textbox', { name: 'Note on this repo' })).toBeNull();
    const toggle = screen.getByRole('button', { name: 'Hide details' });
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
  });
});

describe('the head while the state is unknown', () => {
  it('keeps Show details and Hide, so a refused state never locks the details away', () => {
    panelWith(ORGANIZED, fakeSend({}));

    expect(headButtons()).toEqual(['Show details', '']);
    expect(head().querySelector('.ro-summary')).toBeNull();
  });

  it('takes no room under the head for an empty status line', () => {
    panelWith(ORGANIZED, fakeSend({}));
    const panel = document.querySelector('.ro-panel');

    expect(Array.from(panel?.children ?? [], (child) => child.className)).toEqual([
      'ro-panel-head',
      'ro-status ro-error',
    ]);
    expect(panel?.querySelector('.ro-status')?.textContent).toBe('');
  });
});
