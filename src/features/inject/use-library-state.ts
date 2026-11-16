// Round 3, D56 (the user's items 16 and 17; it reverses L-3 on the user's request): what the
// closed panel and the owner bar show at once, asked as the piece mounts and again when `version`
// changes (after a save or an edit in the details). Membership, owner counts and fork status, and
// since D59 the summary the head draws (at most four folders and tags and a count; D60: the start
// of the note and the first three links for the note row; security review R5-M1: for at most 5
// repositories a tab a minute). The whole note and every link still wait for "Show details". An
// answer that comes after the piece left renders nothing. A failed answer is asked once more
// after a short wait; when that one fails too the line stays empty in its place and the error says
// why (the user's try-out, 2026-11-16: a background left from an older build answered in a shape
// the page refused, and the head stayed empty with no word of why).
import { useEffect, useState } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import type { ResponseData } from '@/shared/messaging/protocol';
import type { LibraryState } from '@/shared/messaging/protocol-inject';
import { useInjectServices } from './inject-services';

export type OwnerCount = ResponseData<'owner/libraryCount'>;

/** A library state, and the `version` it answered (code review M2). */
export interface LibraryAnswer {
  readonly state: LibraryState;
  readonly version: number;
}

/**
 * Security review R5-L4 (D59): a state the budget of the tab refused keeps the box of a plain
 * panel, so it says nothing, and asking again in the same minute is no use.
 */
const QUIET: MessageKey = 'errors.inject.busy';

/** The wait before a failed state answer is asked once more. */
export const STATE_RETRY_MS = 750;

export interface LibraryStateResult {
  readonly answer: LibraryAnswer | null;
  /** Why the last ask failed twice; null once an answer came. */
  readonly error: MessageKey | null;
}

export function useLibraryState(fullName: string, version: number): LibraryStateResult {
  const { send } = useInjectServices();
  const [answered, setAnswered] = useState<LibraryAnswer | null>(null);
  const [error, setError] = useState<MessageKey | null>(null);
  useEffect(() => {
    let live = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const ask = (last: boolean) => {
      void send('annotations/state', { fullName }).then((answer) => {
        if (!live) {
          return;
        }
        if (answer.success) {
          setAnswered({ state: answer.data, version });
          setError(null);
        } else if (answer.error === QUIET) {
          return;
        } else if (last) {
          setError(answer.error);
        } else {
          retry = setTimeout(() => {
            ask(true);
          }, STATE_RETRY_MS);
        }
      });
    };
    ask(false);
    return () => {
      live = false;
      clearTimeout(retry);
    };
  }, [send, fullName, version]);
  return { answer: answered, error };
}

export function useOwnerCount(login: string | undefined): OwnerCount | null {
  const { send } = useInjectServices();
  const [count, setCount] = useState<OwnerCount | null>(null);
  useEffect(() => {
    if (login === undefined) {
      return undefined;
    }
    let live = true;
    void send('owner/libraryCount', { login }).then((answer) => {
      if (live && answer.success) {
        setCount(answer.data);
      }
    });
    return () => {
      live = false;
    };
  }, [send, login]);
  return count;
}
