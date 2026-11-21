// The conflict copies the notes screen shows (T8.09): gist/conflicts, and their resolution through
// gist/resolveConflict. UI review M4: a read that failed stays unread (`list` null, with its
// error), never an empty list; one resolution runs at a time, however fast the second press.
import { useEffect, useRef, useState } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { sendMessage } from '@/shared/messaging/client';
import type { NoteConflictView } from '@/shared/messaging/protocol-gist';

export type ConflictChoice =
  | { readonly kind: 'keep-current' }
  | { readonly kind: 'use-copy' }
  | { readonly kind: 'use-text'; readonly body: string };

export interface NoteConflicts {
  /** The copies, or null until the read succeeds. */
  readonly list: readonly NoteConflictView[] | null;
  /** All the copies waiting (the list holds at most a page of them). */
  readonly total: number;
  readonly error: MessageKey | null;
  /** How many were left after the last resolution, or null. */
  readonly left: number | null;
  readonly pending: boolean;
  readonly resolve: (id: string, choice: ConflictChoice) => Promise<void>;
  readonly reload: () => Promise<void>;
}

export function useNoteConflicts(): NoteConflicts {
  const [list, setList] = useState<readonly NoteConflictView[] | null>(null);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<MessageKey | null>(null);
  const [left, setLeft] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  const load = async () => {
    const answer = await sendMessage('gist/conflicts', {});
    setList(answer.success ? answer.data.conflicts : null);
    setTotal(answer.success ? answer.data.total : 0);
    setError(answer.success ? null : answer.error);
  };
  const loader = useRef(load);
  useEffect(() => {
    void loader.current();
  }, []);
  const resolve = async (id: string, choice: ConflictChoice) => {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    setPending(true);
    const answer = await sendMessage('gist/resolveConflict', { id, choice });
    if (answer.success) {
      setLeft(answer.data.remaining);
      await load();
    } else {
      setError(answer.error);
    }
    inFlight.current = false;
    setPending(false);
  };
  return { list, total, error, left, pending, resolve, reload: load };
}
