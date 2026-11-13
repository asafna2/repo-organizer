// D60 (2026-11-13, the user's choice B+D): hovering the note of the note row for 250ms (a trusted
// pointer on a host in sight), or clicking it (also Enter and Space, a button's click), opens a
// card with the first 500 characters of the note, its line breaks kept, and the links with their
// hosts. Its text enters the page only while it is open. A refused hover is silent; a refused
// click says why, like every action of the closed panel. It closes 200ms after the pointer left
// the note and the card, on Escape (the focus goes back to the note), on a press outside, on a
// scroll of the page (not one inside it), on a resize and when the details open, and it never
// opens while they are open. jsdom has no popovers, so these tests draw the card inside the panel;
// one plays a browser with the Popover API, where the card is a manual popover in the top layer.
import { act, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  fakeSend,
  libraryStateOf,
  named,
  plain,
  renderInFrame,
  summaryStateOf,
  type FrameRender,
  type SendMock,
} from '../../../tests/support/inject-ui';
import { en } from '@/shared/i18n/en';
import type { LibrarySummary } from '@/shared/messaging/protocol-inject';
import { RepoPagePanel } from './RepoPagePanel';

const FULL_NAME = 'example-org/toolkit';
const FIRST_LINE = 'Draws isometric machines in SVG.';
const SECOND_LINE = 'Try it on the diagrams of the extension.';
const NOTE = `${FIRST_LINE}\n${SECOND_LINE}`;
const LINKS = [
  { id: 'l1', host: 'skills.example.test', title: 'Skill site' },
  { id: 'l2', host: 'docs.example.test', title: 'Examples' },
];
const DRAWN = { noteStart: NOTE, links: LINKS, linkCount: 2 };

interface Options {
  readonly trusted?: boolean;
  readonly visible?: boolean;
}

function panelWith(summary: Partial<LibrarySummary>, options: Options = {}): FrameRender {
  const send = fakeSend({
    'annotations/state': libraryStateOf({ summary: summaryStateOf(summary) }),
    'annotations/get': { annotation: null },
    'links/listByOwner': { links: [] },
    'links/open': { opened: true },
    'inject/diagnostic': { recorded: true },
  });
  return renderInFrame(
    <RepoPagePanel fullName={FULL_NAME} onHide={vi.fn()} onChanged={vi.fn()} />,
    { send, trusted: options.trusted ?? true, visible: options.visible ?? true },
  );
}

/** The note: "Note: " and the first line (jsdom's name drops the space after the hidden "Note:"). */
function findNote(): Promise<HTMLElement> {
  return screen.findByRole('button', { name: /^Note: ?Draws isometric machines in SVG\.$/u });
}

function card(): HTMLElement | null {
  return screen.queryByRole('group', { name: en['inject.noteCard.label'] });
}

function openCard(): HTMLElement {
  const found = card();
  if (found === null) {
    throw new Error('The note card is not open.');
  }
  return found;
}

function wait(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function typesSent(send: SendMock): readonly string[] {
  return send.mock.calls.map(([type]) => type);
}

afterEach(() => {
  vi.useRealTimers();
});

describe('the note card on a hover', () => {
  it('opens after 250ms of a trusted hover, with the note and the links with their hosts', async () => {
    panelWith(DRAWN);
    const note = await findNote();
    vi.useFakeTimers();

    fireEvent.pointerEnter(note);
    wait(249);
    expect(card()).toBeNull();
    wait(1);

    const opened = openCard();
    expect(note.getAttribute('aria-expanded')).toBe('true');
    expect(plain(opened.textContent)).toContain(SECOND_LINE);
    const text = opened.querySelector('.ro-note-text');
    expect(text?.textContent).toBe(NOTE);
    expect(text?.getAttribute('dir')).toBe('ltr');
    const links = within(opened).getAllByRole('button');
    expect(links.map((link) => plain(link.textContent))).toEqual([
      'Skill siteskills.example.test',
      'Examplesdocs.example.test',
    ]);
    expect(within(opened).queryByText(en['inject.noteCard.cut'])).toBeNull();
  });

  it('opens not when the pointer leaves before 250ms', async () => {
    panelWith(DRAWN);
    const note = await findNote();
    vi.useFakeTimers();

    fireEvent.pointerEnter(note);
    wait(200);
    fireEvent.pointerLeave(note);
    wait(500);

    expect(card()).toBeNull();
  });

  it.each([
    ['a synthetic hover', { trusted: false }],
    ['a hover on a host out of sight', { visible: false }],
  ])('opens not for %s, and says nothing about it', async (_what, options: Options) => {
    const { send } = panelWith(DRAWN, options);
    const note = await findNote();
    vi.useFakeTimers();

    fireEvent.pointerEnter(note);
    wait(300);

    expect(card()).toBeNull();
    expect(typesSent(send)).toEqual(['annotations/state']);
    expect(document.querySelector('.ro-status')?.textContent).toBe('');
  });

  it('closes 200ms after the pointer left the note and the card, and stays while it is on them', async () => {
    panelWith(DRAWN);
    const note = await findNote();
    vi.useFakeTimers();
    fireEvent.pointerEnter(note);
    wait(250);

    fireEvent.pointerLeave(note);
    wait(150);
    fireEvent.pointerEnter(openCard());
    wait(500);
    expect(card()).not.toBeNull();

    fireEvent.pointerLeave(openCard());
    wait(199);
    expect(card()).not.toBeNull();
    wait(1);
    expect(card()).toBeNull();
    expect(note.getAttribute('aria-expanded')).toBe('false');
  });
});

describe('the note card on a click', () => {
  it('toggles on a click of the note, also from the keyboard (Enter and Space click a button)', async () => {
    panelWith(DRAWN);
    const note = await findNote();

    fireEvent.click(note, { detail: 0 });
    expect(note.getAttribute('aria-expanded')).toBe('true');
    expect(card()).not.toBeNull();

    fireEvent.click(note, { detail: 0 });
    expect(note.getAttribute('aria-expanded')).toBe('false');
    expect(card()).toBeNull();
  });

  it('opens not for a synthetic click', async () => {
    panelWith(DRAWN, { trusted: false });
    const note = await findNote();

    fireEvent.click(note);

    expect(card()).toBeNull();
  });

  it('says why a click on a host out of sight was refused', async () => {
    const { send } = panelWith(DRAWN, { visible: false });
    const note = await findNote();

    fireEvent.click(note);

    expect(card()).toBeNull();
    expect(await screen.findByText(en['errors.inject.hiddenHost'])).toBeTruthy();
    expect(send).toHaveBeenCalledWith('inject/diagnostic', {
      surface: 'repo-page',
      reason: 'hidden-host',
      anchor: 'host',
      property: 'opacity',
    });
  });

  it('closes on Escape and gives the focus back to the note', async () => {
    panelWith(DRAWN);
    const note = await findNote();
    fireEvent.click(note);
    const link = within(openCard()).getByRole('button', {
      name: named('Open in a new tab: Examples'),
    });
    link.focus();

    fireEvent.keyDown(link, { key: 'Escape' });

    expect(card()).toBeNull();
    expect(document.activeElement).toBe(note);
  });

  it('keeps its text out of the page while it is closed', async () => {
    panelWith(DRAWN);
    const note = await findNote();
    const page = () => plain(document.body.textContent);
    expect(page()).not.toContain(SECOND_LINE);
    expect(page()).not.toContain('docs.example.test');

    fireEvent.click(note);
    expect(page()).toContain(SECOND_LINE);
    fireEvent.click(note);

    expect(page()).not.toContain(SECOND_LINE);
    expect(page()).not.toContain('docs.example.test');
  });

  it('says that the rest of a longer note is in Show details', async () => {
    panelWith({ ...DRAWN, noteCut: true });
    fireEvent.click(await findNote());

    const opened = openCard();

    expect(opened.querySelector('.ro-note-text')?.hasAttribute('data-cut')).toBe(true);
    expect(within(opened).getByText(en['inject.noteCard.cut'])).toBeTruthy();
  });

  it('says how many more links there are, never which', async () => {
    panelWith({ noteStart: NOTE, links: LINKS, linkCount: 5 });
    fireEvent.click(await findNote());

    expect(within(openCard()).getByText('and 3 more links')).toBeTruthy();
  });

  it('draws the note alone for a repository without links', async () => {
    panelWith({ noteStart: NOTE });
    fireEvent.click(await findNote());

    const opened = openCard();

    expect(within(opened).queryByText(en['inject.links.title'])).toBeNull();
    expect(opened.querySelector('.ro-card-sep')).toBeNull();
    expect(within(opened).getByText(en['inject.note.title'])).toBeTruthy();
  });

  it('opens a link of the card from the background on a trusted click on a host in sight', async () => {
    const { send } = panelWith(DRAWN);
    fireEvent.click(await findNote());

    fireEvent.click(
      within(openCard()).getByRole('button', { name: named('Open in a new tab: Examples') }),
    );

    await vi.waitFor(() => {
      expect(send).toHaveBeenCalledWith('links/open', { fullName: FULL_NAME, id: 'l2' });
    });
  });
});

describe('what closes the note card', () => {
  it('closes on a press outside it, and stays on a press inside it', async () => {
    panelWith(DRAWN);
    fireEvent.click(await findNote());

    fireEvent.pointerDown(openCard());
    expect(card()).not.toBeNull();
    fireEvent.pointerDown(screen.getByRole('button', { name: en['inject.panel.open'] }));
    expect(card()).toBeNull();

    fireEvent.click(await findNote());
    fireEvent.pointerDown(document.body);
    expect(card()).toBeNull();
  });

  it('closes on Escape from elsewhere on the page, and leaves the focus where it is', async () => {
    panelWith(DRAWN);
    const outside = document.body.appendChild(document.createElement('input'));
    fireEvent.click(await findNote());
    outside.focus();

    fireEvent.keyDown(outside, { key: 'Escape' });

    expect(card()).toBeNull();
    expect(document.activeElement).toBe(outside);
    outside.remove();
  });

  it('closes on a scroll of the page and on a resize, but not on a scroll inside it', async () => {
    panelWith(DRAWN);
    const note = await findNote();
    fireEvent.click(note);

    fireEvent.scroll(openCard());
    expect(card()).not.toBeNull();
    fireEvent.scroll(window);
    expect(card()).toBeNull();

    fireEvent.click(note);
    fireEvent(window, new Event('resize'));
    expect(card()).toBeNull();
  });

  it('closes when the details open, never opens while they are open, and stays closed after', async () => {
    panelWith(DRAWN);
    const note = await findNote();
    fireEvent.click(note);

    fireEvent.click(screen.getByRole('button', { name: en['inject.panel.open'] }));
    const toggle = await screen.findByRole('button', { name: en['inject.panel.close'] });
    expect(card()).toBeNull();
    expect(note.isConnected).toBe(true);

    fireEvent.click(note);
    expect(card()).toBeNull();
    vi.useFakeTimers();
    fireEvent.pointerEnter(note);
    wait(300);
    expect(card()).toBeNull();
    vi.useRealTimers();

    fireEvent.click(toggle);
    await screen.findByRole('button', { name: en['inject.panel.open'] });
    expect(card()).toBeNull();
  });

  it('stops waiting for a hover once the panel leaves the page', async () => {
    const { unmount } = panelWith(DRAWN);
    const note = await findNote();
    vi.useFakeTimers();
    fireEvent.pointerEnter(note);

    unmount();
    wait(300);
    fireEvent.scroll(window);

    expect(card()).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('where the note card is drawn', () => {
  it('is a sibling of the row in the panel, without a popover where the browser has none', async () => {
    panelWith(DRAWN);
    fireEvent.click(await findNote());

    const opened = openCard();

    expect(opened.parentElement?.classList.contains('ro-panel')).toBe(true);
    expect(opened.previousElementSibling?.classList.contains('ro-note-row')).toBe(true);
    expect(opened.hasAttribute('popover')).toBe(false);
  });

  it('is a manual popover in the top layer where the browser has the Popover API', async () => {
    const show = vi.fn();
    const hide = vi.fn(() => {
      throw new DOMException('Already hidden', 'InvalidStateError');
    });
    // eslint-disable-next-line functional/immutable-data -- jsdom has no Popover API: play one.
    Object.defineProperties(HTMLElement.prototype, {
      showPopover: { value: show, configurable: true },
      hidePopover: { value: hide, configurable: true },
    });
    // jsdom hides a popover it cannot show, so the card is found by its class here.
    const drawn = () => document.querySelector('.ro-note-card');
    try {
      const { unmount } = panelWith(DRAWN);
      const note = await findNote();
      fireEvent.click(note);

      const opened = drawn();
      expect(opened?.getAttribute('popover')).toBe('manual');
      expect(show).toHaveBeenCalledTimes(1);
      expect(show.mock.contexts[0]).toBe(opened);

      fireEvent.click(note);
      expect(drawn()).toBeNull();
      expect(hide).toHaveBeenCalledTimes(1);
      fireEvent.click(note);
      unmount();
      expect(hide).toHaveBeenCalledTimes(2);
    } finally {
      Reflect.deleteProperty(HTMLElement.prototype, 'showPopover');
      Reflect.deleteProperty(HTMLElement.prototype, 'hidePopover');
    }
  });
});
