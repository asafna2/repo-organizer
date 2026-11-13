// D60: the panel of a repository with a note and links, for the tests of its note card
// (note-card.test.tsx, note-card-hover.test.tsx): what the state answers, a render with fake
// services, and the card and the note as a person finds them.
import { act, fireEvent, screen } from '@testing-library/react';
import { vi } from 'vitest';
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
}

/** The panel of `example-org/toolkit` with `summary`, the details and links/open answering. */
export function panelWith(
  summary: Partial<LibrarySummary>,
  options: CardOptions = {},
): FrameRender {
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

/** A person's pointer comes onto the note. */
export function hover(note: HTMLElement): void {
  fireEvent.pointerEnter(note);
}

export function typesSent(send: SendMock): readonly string[] {
  return send.mock.calls.map(([type]) => type);
}
