// Round 3, D56 (the user's items 16 and 17; it reverses L-3 on the user's request): what the
// closed panel and the owner bar show at once, asked as the piece mounts and again when `version`
// changes (after a save or an edit in the details). Membership, owner counts and fork status, and
// since D59 the summary the head draws (at most four folders and tags and a count; D60: the start
// of the note and the first three links for the note row; security review R5-M1: for at most 5
// repositories a tab a minute). The whole note and every link still wait for "Show details". An
// answer that comes after the piece left renders nothing, and a failure leaves the line empty in
// its place.
import { useEffect, useState } from 'react';
import type { ResponseData } from '@/shared/messaging/protocol';
import type { LibraryState } from '@/shared/messaging/protocol-inject';
import { useInjectServices } from './inject-services';

export type OwnerCount = ResponseData<'owner/libraryCount'>;

/** A library state, and the `version` it answered (code review M2). */
export interface LibraryAnswer {
  readonly state: LibraryState;
  readonly version: number;
}

export function useLibraryState(fullName: string, version: number): LibraryAnswer | null {
  const { send } = useInjectServices();
  const [answered, setAnswered] = useState<LibraryAnswer | null>(null);
  useEffect(() => {
    let live = true;
    void send('annotations/state', { fullName }).then((answer) => {
      if (live && answer.success) {
        setAnswered({ state: answer.data, version });
      }
    });
    return () => {
      live = false;
    };
  }, [send, fullName, version]);
  return answered;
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
