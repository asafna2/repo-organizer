// D60 (2026-11-13, the user's choice B+D): a click on the note of the note row (Enter and Space
// click a button too) opens its card through the visibility gate, and a click on a card it opened
// closes it (note-card-hover.test.tsx has the hover). Its text enters the page only while it is
// open. A refused click says why, like every action of the closed panel. The card closes on
// Escape (the focus goes back to the note), on a press outside, on a scroll of the page (not one
// inside it), on a resize and when the details open, and it never opens while they are open.
// jsdom has no popovers, so these tests draw the card inside the panel; one plays a browser with
// the Popover API, where the card is a manual popover in the top layer.
import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { named, plain } from '../../../tests/support/inject-ui';
import {
  DRAWN,
  FULL_NAME,
  LINKS,
  NOTE,
  SECOND_LINE,
  card,
  findNote,
  hover,
  openCard,
  panelWith,
  wait,
} from '../../../tests/support/note-card-ui';
import { en } from '@/shared/i18n/en';

/** Code review L7: a link of the card is named by the title and the host it shows. */
const CARD_LINK = 'Open in a new tab: Examples, docs.example.test';

afterEach(() => {
  vi.useRealTimers();
});

describe('the note card on a click', () => {
  // Code review L12: a click without a pointer (`detail: 0`), as the browser sends for Enter and
  // Space on a button; jsdom makes no click of a key itself.
  it('toggles on a click of the note, also one without a pointer', async () => {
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
      name: named(CARD_LINK),
    });
    link.focus();
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');

    fireEvent.keyDown(link, { key: 'Escape' });

    expect(card()).toBeNull();
    expect(document.activeElement).toBe(note);
    // Code review L5: giving the focus back moves no page.
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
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

    fireEvent.click(within(openCard()).getByRole('button', { name: named(CARD_LINK) }));

    await vi.waitFor(() => {
      expect(send).toHaveBeenCalledWith('links/open', { fullName: FULL_NAME, id: 'l2' });
    });
  });

  // Code review M1: the card covers the panel's status line, so a link of the card says in the
  // card why it did not open (a refused click, a failed open), and the status line stays as it was.
  it('says in the card why one of its links did not open', async () => {
    let shown = true;
    panelWith(DRAWN, {
      without: ['links/open'],
      services: { refusal: () => (shown ? null : 'opacity') },
    });
    fireEvent.click(await findNote());
    const link = within(openCard()).getByRole('button', { name: named(CARD_LINK) });
    const said = () => plain(within(openCard()).getByRole('status').textContent);

    fireEvent.click(link);
    await vi.waitFor(() => {
      expect(said()).toBe(en['errors.messaging.failed']);
    });
    shown = false;
    fireEvent.click(link);

    await vi.waitFor(() => {
      expect(said()).toBe(en['errors.inject.hiddenHost']);
    });
    expect(document.querySelector('.ro-status')?.textContent).toBe('');
  });

  // Code review L7: the note says which card it opens.
  it('points the note at the card while it is open', async () => {
    panelWith(DRAWN);
    const note = await findNote();
    expect(note.hasAttribute('aria-controls')).toBe(false);

    fireEvent.click(note);

    const id = note.getAttribute('aria-controls');
    expect(id).not.toBeNull();
    expect(openCard().id).toBe(id);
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

  // Code review L12: a move back or forward in the history leaves the page the card belongs to.
  it('closes on a move back or forward in the history', async () => {
    panelWith(DRAWN);
    fireEvent.click(await findNote());

    fireEvent(window, new PopStateEvent('popstate'));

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
    hover(note);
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
    hover(note);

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

  // Code review L3: a popover the browser refuses to show stays hidden while the note says the
  // card is open; the card then goes to the panel instead.
  it('draws the card in the panel when the top layer refuses it', async () => {
    const show = vi.fn(() => {
      throw new DOMException('Not allowed here', 'NotSupportedError');
    });
    // eslint-disable-next-line functional/immutable-data -- jsdom has no Popover API: play one.
    Object.defineProperties(HTMLElement.prototype, {
      showPopover: { value: show, configurable: true },
      hidePopover: { value: vi.fn(), configurable: true },
    });
    try {
      panelWith(DRAWN);
      const note = await findNote();
      fireEvent.click(note);

      expect(show).toHaveBeenCalledTimes(1);
      expect(document.querySelector('.ro-note-card')?.hasAttribute('popover')).toBe(false);
      expect(card()).not.toBeNull();
      expect(note.getAttribute('aria-expanded')).toBe('true');
    } finally {
      Reflect.deleteProperty(HTMLElement.prototype, 'showPopover');
      Reflect.deleteProperty(HTMLElement.prototype, 'hidePopover');
    }
  });
});
