// D60 (2026-11-13, the user's choice B+D): hovering the note of the note row for 250ms opens a card
// with the first 500 characters of the note, its line breaks kept, and the links with their
// hosts. Security review M1 and code review M4: only a person's pointer does it. The wait starts
// on a trusted move of a mouse or a pen on the note, on a host in sight; a pointer that only
// comes over it (the browser says so when the page scrolls or moves the note under a resting
// pointer) starts nothing, and nor does a touch. When the 250ms end, the note must still be under
// the pointer and the host in sight. A refused hover is silent. The card closes 200ms after the
// pointer left the note and the card. Code review H1: a click on a card the hover opened pins it;
// only a click on a pinned card closes it.
import { fireEvent, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { plain } from '../../../tests/support/inject-ui';
import {
  DRAWN,
  NOTE,
  SECOND_LINE,
  card,
  findNote,
  hover,
  openCard,
  panelWith,
  pointerGone,
  slideUnder,
  standInForHover,
  typesSent,
  unhover,
  wait,
  type CardOptions,
} from '../../../tests/support/note-card-ui';
import { en } from '@/shared/i18n/en';

beforeEach(() => {
  standInForHover();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the note card on a hover', () => {
  it('opens after 250ms of a trusted hover, with the note and the links with their hosts', async () => {
    panelWith(DRAWN);
    const note = await findNote();
    vi.useFakeTimers();

    hover(note);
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

    hover(note);
    wait(200);
    unhover(note);
    wait(500);

    expect(card()).toBeNull();
  });

  it.each([
    ['a synthetic hover', { trusted: false }],
    ['a hover on a host out of sight', { visible: false }],
  ])('opens not for %s, and says nothing about it', async (_what, options: CardOptions) => {
    const { send } = panelWith(DRAWN, options);
    const note = await findNote();
    vi.useFakeTimers();

    hover(note);
    wait(300);

    expect(card()).toBeNull();
    expect(typesSent(send)).toEqual(['annotations/state']);
    expect(document.querySelector('.ro-status')?.textContent).toBe('');
  });

  it('starts the wait once for many moves, and opens 250ms after the first', async () => {
    panelWith(DRAWN);
    const note = await findNote();
    vi.useFakeTimers();

    hover(note);
    wait(100);
    hover(note);
    wait(100);
    hover(note);
    wait(50);

    expect(card()).not.toBeNull();
  });

  it('closes 200ms after the pointer left the note and the card, and stays while it is on them', async () => {
    panelWith(DRAWN);
    const note = await findNote();
    vi.useFakeTimers();
    hover(note);
    wait(250);

    unhover(note);
    wait(150);
    hover(openCard());
    wait(500);
    expect(card()).not.toBeNull();

    unhover(openCard());
    wait(199);
    expect(card()).not.toBeNull();
    wait(1);
    expect(card()).toBeNull();
    expect(note.getAttribute('aria-expanded')).toBe('false');
  });

  // Code review L8: selecting text in the card drags the pointer out of it, a button held.
  it('stays when the pointer leaves with a button held, as a text selection does', async () => {
    panelWith(DRAWN);
    const note = await findNote();
    vi.useFakeTimers();
    hover(note);
    wait(250);

    fireEvent.pointerLeave(openCard(), { pointerType: 'mouse', buttons: 1 });
    wait(500);

    expect(card()).not.toBeNull();
  });
});

// Security review M1 and code review M4: a hover the page causes, or one that stops being a hover
// before the 250ms end, opens nothing, and says nothing.
describe('a hover that is not a person resting on the note', () => {
  it('starts nothing for a pointer that only comes over the note, as when the page moves it', async () => {
    const { send } = panelWith(DRAWN);
    const note = await findNote();
    vi.useFakeTimers();

    slideUnder(note);
    wait(300);

    expect(card()).toBeNull();
    expect(typesSent(send)).toEqual(['annotations/state']);
  });

  it('starts nothing for a touch, which has no hover', async () => {
    panelWith(DRAWN);
    const note = await findNote();
    vi.useFakeTimers();

    fireEvent.pointerEnter(note, { pointerType: 'touch' });
    fireEvent.pointerMove(note, { pointerType: 'touch', movementX: 4, movementY: 2 });
    wait(300);

    expect(card()).toBeNull();
  });

  it('opens not when the pointer is gone from the note as the 250ms end, unheard', async () => {
    panelWith(DRAWN);
    const note = await findNote();
    vi.useFakeTimers();

    hover(note);
    wait(100);
    pointerGone();
    wait(300);

    expect(card()).toBeNull();
  });

  it('opens not when the host went out of sight during the 250ms, and says nothing', async () => {
    let shown = true;
    const { send } = panelWith(DRAWN, {
      services: { refusalOf: () => (shown ? null : 'opacity') },
    });
    const note = await findNote();
    vi.useFakeTimers();

    hover(note);
    wait(100);
    shown = false;
    wait(300);

    expect(card()).toBeNull();
    expect(typesSent(send)).toEqual(['annotations/state']);
    expect(document.querySelector('.ro-status')?.textContent).toBe('');
  });
});

// Code review H1: the time from reaching the note to clicking it is often more than 250ms, so the
// hover has opened the card by the time of the click. That click keeps it (the user's "clicking it
// opens a card"): it pins the card, which then stays when the pointer leaves, and only a click on
// a pinned card closes it.
describe('a click on a card the hover opened', () => {
  it('pins the card, and the next click closes it', async () => {
    panelWith(DRAWN);
    const note = await findNote();
    vi.useFakeTimers();
    hover(note);
    wait(250);
    expect(card()).not.toBeNull();

    fireEvent.click(note);
    expect(card()).not.toBeNull();
    expect(note.getAttribute('aria-expanded')).toBe('true');
    unhover(note);
    wait(500);
    expect(card()).not.toBeNull();

    fireEvent.click(note);
    expect(card()).toBeNull();
    expect(note.getAttribute('aria-expanded')).toBe('false');
  });

  it('keeps a card the pointer left, when the click pins it during the wait to close', async () => {
    panelWith(DRAWN);
    const note = await findNote();
    vi.useFakeTimers();
    hover(note);
    wait(250);

    unhover(note);
    wait(100);
    fireEvent.click(note);
    wait(500);

    expect(card()).not.toBeNull();
  });
});
