import { vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { initialSyncState } from '../../src/shared/db/schema';
import type { SyncState } from '../../src/shared/db/types';
import { gistStatus } from './gist-ui';

// Plays the background service worker for page tests: answers runtime messages like the router.

export interface SeenMessage {
  readonly type: string;
  readonly payload: unknown;
}

export type Answer = (message: SeenMessage) => unknown;

function isMessage(value: unknown): value is SeenMessage {
  return typeof value === 'object' && value !== null && 'type' in value;
}

/** Answers every message with `answer(message)` as data; returns a spy of the messages seen. */
export function playBackground(answer: Answer) {
  const seen = vi.fn<(message: SeenMessage) => void>();
  fakeBrowser.runtime.onMessage.addListener(
    (message: unknown, _sender: unknown, sendResponse: (response: unknown) => void) => {
      if (isMessage(message)) {
        seen(message);
        const respond = (data: unknown): void => {
          sendResponse(
            typeof data === 'string' && data.startsWith('errors.')
              ? { success: false, error: data }
              : { success: true, data },
          );
        };
        const data = answer(message);
        // A promise answers when it settles: a request still in flight (one that never settles
        // stays in flight).
        if (data instanceof Promise) {
          void data.then(respond);
        } else {
          respond(data);
        }
      }
      return true;
    },
  );
  return seen;
}

/** The answer to `sync/status`, with each source's state changed by `overrides`. */
export function syncStatus(
  overrides: {
    readonly running?: boolean;
    readonly starred?: Partial<SyncState>;
    readonly owned?: Partial<SyncState>;
  } = {},
) {
  return {
    running: overrides.running ?? false,
    starred: { ...initialSyncState('starred'), ...overrides.starred },
    owned: { ...initialSyncState('owned'), ...overrides.owned },
  };
}

/** A typical background: status for `sync/status`, accepted for start and cancel. */
export function defaultAnswers(status = syncStatus()): Answer {
  return ({ type }) => {
    if (type === 'sync/status') {
      return status;
    }
    if (type === 'gist/status') {
      // Gist sync is off, as on a new profile (the settings show its section).
      return { status: gistStatus() };
    }
    if (type === 'repos/list') {
      return { total: 0, items: [] };
    }
    return { accepted: true };
  };
}
