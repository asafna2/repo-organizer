// D60: the panel of a repository with a note and links, for the tests of its note card
// (note-card.test.tsx, note-card-hover.test.tsx): what the state answers, a render with fake
// services, the card and the note as a person finds them, and a mouse pointer. jsdom keeps no
// hover state, so `standInForHover` plays the browser's `:hover` from where the pointer is.
import { act, fireEvent, screen } from '@testing-library/react';
import { vi } from 'vitest';
import type { InjectServices } from '../../src/features/inject/inject-services';
import { RepoPagePanel } from '../../src/features/inject/RepoPagePanel';
import { en } from '../../src/shared/i18n/en';
import type { LibrarySummary } from '../../src/shared/messaging/protocol-inject';
import {
  fakeSend,
  libraryStateOf,
  renderInFrame,
  summaryStateOf,
  type FrameRender,
  type SendMock,
} from './inject-ui';

export const FULL_NAME = 'example-org/toolkit';
export const FIRST_LINE = 'Draws isometric machines in SVG.';
export const SECOND_LINE = 'Try it on the diagrams of the extension.';
export const NOTE = `${FIRST_LINE}\n${SECOND_LINE}`;
export const LINKS = [
  { id: 'l1', host: 'skills.example.test', title: 'Skill site' },
  { id: 'l2', host: 'docs.example.test', title: 'Examples' },
];
export const DRAWN = { noteStart: NOTE, links: LINKS, linkCount: 2 };

export interface CardOptions {
  readonly trusted?: boolean;
  readonly visible?: boolean;
  readonly services?: Partial<InjectServices>;
  /** Message types the background fails. */
  readonly without?: readonly string[];
}

/** The panel of `example-org/toolkit` with `summary`, the details and links/open answering. */
export function panelWith(
  summary: Partial<LibrarySummary>,
  options: CardOptions = {},
): FrameRender {
  const answers = {
    'annotations/state': libraryStateOf({ summary: summaryStateOf(summary) }),
    'annotations/get': { annotation: null },
    'links/listByOwner': { links: [] },
    'links/open': { opened: true },
    'inject/diagnostic': { recorded: true },
  };
  const without = new Set(options.without ?? []);
  const send = fakeSend(
    Object.fromEntries(Object.entries(answers).filter(([type]) => !without.has(type))),
  );
  return renderInFrame(
    <RepoPagePanel fullName={FULL_NAME} onHide={vi.fn()} onChanged={vi.fn()} />,
    {
      send,
      trusted: options.trusted ?? true,
      visible: options.visible ?? true,
      ...(options.services === undefined ? {} : { services: options.services }),
    },
  );
}

/** The note: "Note: " and the first line (jsdom's name drops the space after the hidden "Note:"). */
export function findNote(): Promise<HTMLElement> {
  return screen.findByRole('button', { name: /^Note: ?Draws isometric machines in SVG\.$/u });
}

export function card(): HTMLElement | null {
  return screen.queryByRole('group', { name: en['inject.noteCard.label'] });
}

export function openCard(): HTMLElement {
  const found = card();
  if (found === null) {
    throw new Error('The note card is not open.');
  }
  return found;
}

/** Lets `ms` of fake time pass, with React's updates. */
export function wait(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

/** Where the mouse pointer is, for the stand-in of `:hover`. */
let under: Element | null = null;

/** Plays the browser's `:hover`, from where the pointer of these helpers is. */
export function standInForHover(): void {
  under = null;
  // eslint-disable-next-line @typescript-eslint/unbound-method -- called on each element below.
  const matches = Element.prototype.matches;
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function (
    this: Element,
    selector: string,
  ): boolean {
    return selector === ':hover'
      ? under !== null && this.contains(under)
      : matches.call(this, selector);
  });
}

const MOUSE = { pointerType: 'mouse' } as const;

/** A person moves the mouse onto `element`: it comes over it, and moves on it. */
export function hover(element: HTMLElement): void {
  under = element;
  fireEvent.pointerEnter(element, MOUSE);
  fireEvent.pointerMove(element, { ...MOUSE, movementX: 3, movementY: 1 });
}

/** The mouse leaves `element`, which hears it. */
export function unhover(element: HTMLElement): void {
  under = null;
  fireEvent.pointerLeave(element, MOUSE);
}

/** The mouse is gone from where it was, and nothing heard it leave (a page stopped pointerout). */
export function pointerGone(): void {
  under = null;
}

/** The page moved `element` under a resting mouse: the browser says it is over it, no move. */
export function slideUnder(element: HTMLElement): void {
  under = element;
  fireEvent.pointerEnter(element, MOUSE);
  fireEvent.pointerMove(element, { ...MOUSE, movementX: 0, movementY: 0 });
}

export function typesSent(send: SendMock): readonly string[] {
  return send.mock.calls.map(([type]) => type);
}
