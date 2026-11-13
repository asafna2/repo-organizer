// D60 (2026-11-13, the user's choice B+D): hovering the note of the note row for 250ms (a trusted
// pointer on a host in sight) opens a card with the first 500 characters of the note, its line
// breaks kept, and the links with their hosts. A refused hover is silent. The card closes 200ms
// after the pointer left the note and the card. Code review H1: a click on a card the hover opened
// pins it; only a click on a pinned card closes it.
import { fireEvent, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
  typesSent,
  wait,
  type CardOptions,
} from '../../../tests/support/note-card-ui';
import { en } from '@/shared/i18n/en';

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
    fireEvent.pointerLeave(note);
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

  it('closes 200ms after the pointer left the note and the card, and stays while it is on them', async () => {
    panelWith(DRAWN);
    const note = await findNote();
    vi.useFakeTimers();
    hover(note);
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
    fireEvent.pointerLeave(note);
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

    fireEvent.pointerLeave(note);
    wait(100);
    fireEvent.click(note);
    wait(500);

    expect(card()).not.toBeNull();
  });
});
