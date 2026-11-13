// D60 (2026-11-13, the user's choice B+D after the mockups): "if there is a note and a link I want
// to see them, so I understand in a second what the repository does". The closed panel of a
// repository in the library with a note or links gets a second row under its head: the first line
// of the note (at most 160 characters in the page, in its own direction) and up to three link
// chips by title, then "+N". The hosts stay out of the row (only the open card shows them). A chip
// opens its link from the background (links/open) on a trusted click on a host in sight; a refused
// click says why in the panel's status line. No row without a note and links, without a summary
// (past the bucket of names), or with the switch off (panel-summary-off.test.tsx).
import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  fakeSend,
  libraryStateOf,
  named,
  plain,
  renderInFrame,
  summaryOf,
  summaryStateOf,
  type SendMock,
} from '../../../tests/support/inject-ui';
import { en } from '@/shared/i18n/en';
import type { LibrarySummary } from '@/shared/messaging/protocol-inject';
import { RepoPagePanel } from './RepoPagePanel';

const FULL_NAME = 'example-org/toolkit';
const FIRST_LINE = 'Draws isometric machines in SVG.';
const NOTE = `${FIRST_LINE}\nTry it on the diagrams of the extension.`;
/** "Note: " and the first line (jsdom's name drops the space that ends the hidden "Note:"). */
const NOTE_NAME = /^Note: ?Draws isometric machines in SVG\.$/u;
const LINKS = [
  { id: 'l1', host: 'skills.example.test', title: 'Skill site' },
  { id: 'l2', host: 'docs.example.test', title: 'Examples' },
  // Security review L2: a link saved without a title of its own stores its host as the title.
  { id: 'l3', host: 'chat.example.test', title: 'chat.example.test' },
];
const DRAWN = { noteStart: NOTE, links: LINKS, linkCount: 3 };

interface Options {
  readonly trusted?: boolean;
  readonly visible?: boolean;
  readonly answers?: Readonly<Record<string, unknown>>;
}

function panelWith(summary: Partial<LibrarySummary> | null, options: Options = {}): SendMock {
  const send = fakeSend({
    'annotations/state': libraryStateOf({
      summary: summary === null ? null : summaryStateOf(summary),
    }),
    'inject/diagnostic': { recorded: true },
    'links/open': { opened: true },
    ...options.answers,
  });
  renderInFrame(<RepoPagePanel fullName={FULL_NAME} onHide={vi.fn()} onChanged={vi.fn()} />, {
    send,
    trusted: options.trusted ?? true,
    visible: options.visible ?? true,
  });
  return send;
}

function findRow(): Promise<HTMLElement> {
  return screen.findByRole('group', { name: en['inject.noteRow.label'] });
}

function queryRow(): HTMLElement | null {
  return screen.queryByRole('group', { name: en['inject.noteRow.label'] });
}

function typesSent(send: SendMock): readonly string[] {
  return send.mock.calls.map(([type]) => type);
}

function status(): string {
  return plain(document.querySelector('.ro-status')?.textContent);
}

/** Lets the answer of the state come, then the panel draw it. */
async function settled(): Promise<void> {
  await screen.findByRole('button', { name: en['inject.panel.edit'] });
}

describe('the note row of a repository in the library', () => {
  it('draws the first line of the note and the link titles under the head, at once', async () => {
    const send = panelWith(DRAWN);

    const row = await findRow();

    expect(row.previousElementSibling?.className).toBe('ro-panel-head');
    expect(row.nextElementSibling?.className).toBe('ro-status ro-error');
    const note = within(row).getByRole('button', { name: NOTE_NAME });
    expect(plain(note.textContent)).toBe(`Note: ${FIRST_LINE}`);
    expect(note.getAttribute('aria-expanded')).toBe('false');
    expect(plain(row.textContent)).not.toContain('Try it on the diagrams');
    const chips = within(row)
      .getAllByRole('button')
      .filter((button) => button !== note);
    expect(chips.map((chip) => plain(chip.textContent))).toEqual([
      'Skill site',
      'Examples',
      'chat.example.test',
    ]);
    expect(chips[0]?.getAttribute('aria-label')).toSatisfy(named('Open in a new tab: Skill site'));
    expect(document.body.textContent).not.toContain('skills.example.test');
    expect(document.body.textContent).not.toContain('docs.example.test');
    expect(row.querySelector('[title]')).toBeNull();
    expect(typesSent(send)).toEqual(['annotations/state']);
  });

  // Code review L6: a line cut at 160 says so, with an ellipsis the stylesheet draws after it.
  it('puts at most 160 characters of the first line into the page, and marks a cut one', async () => {
    panelWith({ noteStart: `${'a'.repeat(160)}PAST-THE-LIMIT and more\nA second line` });

    const row = await findRow();

    const line = row.querySelector('bdi');
    expect(line?.textContent).toBe('a'.repeat(159));
    expect(line?.hasAttribute('data-cut')).toBe(true);
    expect(document.body.textContent).not.toContain('PAST-THE-LIMIT');
  });

  it('gives a first line of 160 characters whole, with no mark', async () => {
    panelWith({ noteStart: `${'b'.repeat(160)}\nA second line` });

    const line = (await findRow()).querySelector('bdi');

    expect(line?.textContent).toBe('b'.repeat(160));
    expect(line?.hasAttribute('data-cut')).toBe(false);
  });

  it('lays out the first line of the note by its own text', async () => {
    panelWith({ noteStart: 'proveskit ב-GitHub הוא ארגון של חלליות קטנות\nשורה שנייה' });

    const row = await findRow();

    expect(row.querySelector('bdi')?.getAttribute('dir')).toBe('rtl');
    expect(document.body.textContent).not.toContain('שורה שנייה');
  });

  it('says how many more links there are, never which', async () => {
    panelWith({ ...DRAWN, linkCount: 7 });

    const row = await findRow();

    const more = within(row).getByText('+4');
    expect(more.getAttribute('aria-hidden')).toBe('true');
    expect(plain(more.parentElement?.textContent)).toBe('+4and 4 more links');
  });

  it('shows only the links of a repository without a note', async () => {
    panelWith({ links: LINKS.slice(0, 1), linkCount: 1 });
    const links = await findRow();
    expect(
      within(links)
        .getAllByRole('button')
        .map((button) => plain(button.textContent)),
    ).toEqual(['Skill site']);
    expect(links.querySelector('.ro-note-open')).toBeNull();
  });

  it('shows only the note of a repository without links', async () => {
    panelWith({ noteStart: NOTE });

    const row = await findRow();

    expect(within(row).getAllByRole('button')).toHaveLength(1);
    expect(row.querySelector('.ro-note-links')).toBeNull();
  });

  it('draws no row without a note and links, nor without a summary', async () => {
    panelWith({});
    await settled();
    expect(queryRow()).toBeNull();
    const panel = document.querySelector('.ro-panel');
    expect(Array.from(panel?.children ?? [], (child) => child.className)).toEqual([
      'ro-panel-head',
      'ro-status ro-error',
    ]);
  });

  it('draws no row past the bucket of names, where the state has no summary', async () => {
    panelWith(null);
    await settled();

    expect(queryRow()).toBeNull();
  });

  // The details still list the whole note and every link; the row stays, so the page does not
  // jump a second time.
  it('stays under the head while the details are open', async () => {
    panelWith(DRAWN, {
      answers: {
        'annotations/get': { annotation: { ...summaryOf(), note: NOTE } },
        'links/listByOwner': { links: [] },
      },
    });
    const row = await findRow();
    const children = () =>
      Array.from(document.querySelector('.ro-panel')?.children ?? [], (child) => child.className);
    expect(children()).toEqual(['ro-panel-head', 'ro-note-row', 'ro-status ro-error']);

    const note = within(row).getByRole('button', { name: NOTE_NAME });
    expect(note.hasAttribute('aria-disabled')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: en['inject.panel.open'] }));
    await screen.findByRole('textbox', { name: en['inject.note.field'] });

    expect(row.isConnected).toBe(true);
    // Code review L7: the note opens nothing while the details are open, and says so.
    expect(note.getAttribute('aria-disabled')).toBe('true');
    expect(children()).toEqual([
      'ro-panel-head',
      'ro-note-row',
      'ro-status ro-error',
      'ro-panel-body',
    ]);
  });
});

describe('a link chip of the note row', () => {
  it('opens its link from the background on a trusted click on a host in sight', async () => {
    const send = panelWith(DRAWN);
    const row = await findRow();

    fireEvent.click(
      within(row).getByRole('button', { name: named('Open in a new tab: Examples') }),
    );

    await vi.waitFor(() => {
      expect(send).toHaveBeenCalledWith('links/open', { fullName: FULL_NAME, id: 'l2' });
    });
    expect(status()).toBe('');
  });

  it('ignores a synthetic click', async () => {
    const send = panelWith(DRAWN, { trusted: false });
    const row = await findRow();

    fireEvent.click(
      within(row).getByRole('button', { name: named('Open in a new tab: Examples') }),
    );
    await Promise.resolve();

    expect(typesSent(send)).not.toContain('links/open');
  });

  it('says why a click on a host out of sight was refused, and opens nothing', async () => {
    const send = panelWith(DRAWN, { visible: false });
    const row = await findRow();

    fireEvent.click(
      within(row).getByRole('button', { name: named('Open in a new tab: Examples') }),
    );

    expect(await screen.findByText(en['errors.inject.hiddenHost'])).toBeTruthy();
    expect(send).toHaveBeenCalledWith('inject/diagnostic', {
      surface: 'repo-page',
      reason: 'hidden-host',
      anchor: 'host',
      property: 'opacity',
    });
    expect(typesSent(send)).not.toContain('links/open');
  });

  it('says in the status line why a link did not open', async () => {
    const send = fakeSend({
      'annotations/state': libraryStateOf({ summary: summaryStateOf(DRAWN) }),
    });
    renderInFrame(<RepoPagePanel fullName={FULL_NAME} onHide={vi.fn()} onChanged={vi.fn()} />, {
      send,
    });
    const row = await findRow();

    fireEvent.click(
      within(row).getByRole('button', { name: named('Open in a new tab: Examples') }),
    );

    await vi.waitFor(() => {
      expect(status()).toBe(en['errors.messaging.failed']);
    });
  });
});
