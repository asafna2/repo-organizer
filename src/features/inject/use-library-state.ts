// Round 3, D56 (the user's items 16 and 17; it reverses L-3 on the user's request): what the
// closed panel and the owner bar show at once, asked as the piece mounts and again when `version`
// changes (after "Save in extension"). Free reads of membership, owner counts and fork status
// only; notes, links and tags still wait for "Show details". An answer that comes after the piece
// left renders nothing, and a failure leaves the line empty in its place.
import { useEffect, useState } from 'react';
import type { ResponseData } from '@/shared/messaging/protocol';
import type { LibraryState } from '@/shared/messaging/protocol-inject';
import { useInjectServices } from './inject-services';

export type OwnerCount = ResponseData<'owner/libraryCount'>;

export function useLibraryState(fullName: string, version: number): LibraryState | null {
  const { send } = useInjectServices();
  const [state, setState] = useState<LibraryState | null>(null);
  useEffect(() => {
    let live = true;
    void send('annotations/state', { fullName }).then((answer) => {
      if (live && answer.success) {
        setState(answer.data);
      }
    });
    return () => {
      live = false;
    };
  }, [send, fullName, version]);
  return state;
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
