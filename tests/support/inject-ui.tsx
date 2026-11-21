import { render, type RenderResult } from '@testing-library/react';
import type { ReactElement } from 'react';
import { vi, type Mock } from 'vitest';
import {
  InjectFrame,
  createModeStore,
  type InjectServices,
  type Send,
} from '../../src/features/inject/inject-services';
import { createAutosavePacer } from '../../src/features/inject/note-autosave';
import { createNoteDrafts } from '../../src/features/inject/note-drafts';
import type { Locale } from '../../src/shared/i18n/locale';
import type {
  AnnotationSummary,
  LibraryState,
  LibrarySummary,
} from '../../src/shared/messaging/protocol-inject';

// Shared helpers for the injected UI (Phase 7 UI half): a summary of a repository of the library,
// and a render inside the injected frame with fake services. Testing Library's events are not
// trusted (`isTrusted` is false), so the gate is replaced unless a test checks it.

export const NOW = Date.parse('2026-11-03T12:00:00Z');

/** Text without the bidi isolates the translator puts around string parameters. */
export function plain(text: string | null | undefined): string {
  return (text ?? '').replace(/[⁨⁩]/gu, '');
}

/** A name matcher that ignores those isolates. */
export function named(text: string): (name: string) => boolean {
  return (name) => plain(name) === text;
}

export function summaryOf(overrides: Partial<AnnotationSummary> = {}): AnnotationSummary {
  return {
    fullName: 'example-org/toolkit',
    repoId: 10,
    sources: { starred: true, owned: false, saved: false },
    starredAt: '2026-10-27T09:00:00Z',
    tags: [],
    notePreview: null,
    dueAt: null,
    linkCount: 0,
    ...overrides,
  };
}

/**
 * The summary of a repository in the library with nothing on it, with `overrides` (D59; D60: no
 * note start and no links).
 */
export function summaryStateOf(overrides: Partial<LibrarySummary> = {}): LibrarySummary {
  return {
    items: [],
    moreCount: 0,
    noteStart: null,
    noteCut: false,
    links: [],
    linkCount: 0,
    ...overrides,
  };
}

/**
 * The library state of a repository in the library with nothing on it, with `overrides`; outside
 * the library (`inLibrary: false`) it has no summary unless the overrides give one.
 */
export function libraryStateOf(overrides: Partial<LibraryState> = {}): LibraryState {
  const inLibrary = overrides.inLibrary ?? true;
  return {
    inLibrary,
    fork: null,
    upstreamFork: null,
    summary: inLibrary ? summaryStateOf() : null,
    ...overrides,
  };
}

export type SendMock = Mock<(type: string, payload: unknown) => Promise<unknown>>;

export interface FrameOptions {
  readonly send?: SendMock;
  readonly trusted?: boolean;
  /** UI security review L-2: false plays a host the page made invisible. */
  readonly visible?: boolean;
  readonly locale?: Locale;
  /** Services that replace the fakes, such as a host that becomes invisible later. */
  readonly services?: Partial<InjectServices>;
}

export interface FrameRender extends RenderResult {
  readonly send: SendMock;
  readonly services: InjectServices;
}

/** A send that answers every type with `{ success: true, data }` from `answers`, or fails. */
export function fakeSend(answers: Readonly<Record<string, unknown>> = {}): SendMock {
  return vi.fn((type: string) =>
    Promise.resolve(
      Object.hasOwn(answers, type)
        ? { success: true, data: answers[type] }
        : { success: false, error: 'errors.messaging.failed' },
    ),
  );
}

export function servicesOf(send: SendMock, trusted = true, visible = true): InjectServices {
  return {
    send: send as unknown as Send,
    trust: trusted ? () => true : (event) => event.isTrusted,
    refusal: () => (visible ? null : 'opacity'),
    refusalOf: () => (visible ? null : 'opacity'),
    now: () => NOW,
    timeZone: 'UTC',
    mode: createModeStore('light'),
    drafts: createNoteDrafts(),
    notePacer: createAutosavePacer(() => Date.now()),
  };
}

export function renderInFrame(node: ReactElement, options: FrameOptions = {}): FrameRender {
  const send = options.send ?? fakeSend();
  const services = {
    ...servicesOf(send, options.trusted ?? true, options.visible ?? true),
    ...options.services,
  };
  const result = render(
    <InjectFrame services={services} locale={options.locale ?? 'en'}>
      {node}
    </InjectFrame>,
  );
  return { ...result, send, services };
}
