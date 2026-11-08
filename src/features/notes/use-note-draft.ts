// T3.09, review H1: the note editor's state. The note is read live from the database (one
// liveQuery per open repository, not the shared index, which lags behind writes), and the field
// shows only after the first read. What the user types is saved 800 ms after the last change,
// and at once when the field loses the focus, the editor closes or the page is hidden (review
// L1). How a stored change meets the draft is note-draft.ts. Try-out 2026-11-08: the state says
// when the last save finished, on an injectable clock, so the editor can show the time. Round 2:
// the same draft serves a folder's note; the editor reads and writes through the store it is given.
import { liveQuery } from 'dexie';
import { useEffect, useMemo, useState } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { logger } from '@/shared/logger';
import type { Result } from '@/shared/result';
import { systemClock, type Clock } from '@/shared/time/clock';
import {
  firstDraft,
  forgetUnsaved,
  receiveSnapshot,
  rememberUnsaved,
  snapshotOf,
  unsavedNote,
  type DraftState,
  type NoteKey,
  type NoteSnapshot,
  type StoredNote,
} from './note-draft';

export const NOTE_AUTOSAVE_MS = 800;

/** Why a save failed, as the editor says it. */
export interface NoteSaveError {
  readonly messageKey: MessageKey;
}

/** Where an editor reads and writes its note: the note store, or a folder's note (round 2). */
export interface NoteDraftStore<K extends NoteKey> {
  readonly get: (key: K) => Promise<StoredNote | null>;
  readonly save: (key: K, body: string) => Promise<Result<StoredNote | null, NoteSaveError>>;
}

export interface NoteDraftOptions<K extends NoteKey> {
  /** Whose note: a repository's id with the note store, or a folder's id with its own store. */
  readonly noteKey: K;
  readonly store: NoteDraftStore<K>;
  readonly delayMs?: number;
  /** When a save finished (try-out 2026-11-08); the system clock by default. */
  readonly clock?: Clock;
}

export interface SaveState {
  /** The field holds text that is not saved yet. */
  readonly pending: boolean;
  readonly error: MessageKey | null;
  /** A save finished since the last change (announced once). */
  readonly saved: boolean;
  /** When that save finished, in epoch ms on the editor's clock; null while `saved` is false. */
  readonly savedAt: number | null;
}

const UNSAVED: SaveState = { pending: false, error: null, saved: false, savedAt: null };

export type ReadState = 'loading' | 'ready' | 'failed';

interface Core {
  readonly draft: DraftState | null;
  /** The last snapshot read while a save was in flight, checked again once the saves land. */
  readonly readDuringSave: NoteSnapshot | null;
  readonly timer: ReturnType<typeof setTimeout> | null;
}

/** The editor's store, bound to its note. */
interface BoundNote {
  readonly key: NoteKey;
  readonly read: () => Promise<StoredNote | null>;
  readonly write: (body: string) => Promise<SaveResult>;
  readonly delayMs: number;
  readonly clock: Clock;
}

/** One editor's draft, outside React: React only shows the text and state it reports. */
interface Editor {
  readonly options: BoundNote;
  readonly showText: (text: string) => void;
  readonly showState: (state: SaveState) => void;
  readonly cell: { current: Core };
}

type SaveResult = Result<StoredNote | null, NoteSaveError>;

function apply(editor: Editor, next: DraftState, readDuringSave: NoteSnapshot | null): void {
  const { cell } = editor;
  const shown = cell.current.draft?.typed;
  cell.current = { ...cell.current, draft: next, readDuringSave };
  if (shown !== next.typed) {
    editor.showText(next.typed);
  }
}

function receive(editor: Editor, snapshot: NoteSnapshot): void {
  const { draft } = editor.cell.current;
  if (draft === null) {
    apply(editor, firstDraft(snapshot, unsavedNote(editor.options.key)), null);
    return;
  }
  const saving = draft.saving > 0;
  apply(editor, receiveSnapshot(draft, snapshot, saving), saving ? snapshot : null);
}

/** The draft once the save of `body` (which replaced `previous`) has landed. */
function afterSave(draft: DraftState, body: string, previous: string, result: SaveResult) {
  const landed: DraftState = { ...draft, saving: draft.saving - 1 };
  const latest = landed.stored === body;
  if (!result.success) {
    return { ...landed, stored: latest ? previous : landed.stored };
  }
  return { ...landed, stamp: latest ? (result.data?.updatedAt ?? null) : landed.stamp };
}

function settle(editor: Editor, body: string, previous: string, result: SaveResult): void {
  const { draft, readDuringSave } = editor.cell.current;
  if (draft === null) {
    return;
  }
  if (result.success) {
    forgetUnsaved(editor.options.key, body);
  }
  const after = afterSave(draft, body, previous, result);
  if (after.saving === 0 && readDuringSave !== null) {
    apply(editor, receiveSnapshot(after, readDuringSave, true), null);
  } else {
    apply(editor, after, readDuringSave);
  }
  const shown = editor.cell.current.draft ?? after;
  const pending = shown.typed !== shown.stored;
  const error = result.success ? null : result.error.messageKey;
  const saved = result.success && !pending;
  editor.showState({ pending, error, saved, savedAt: saved ? editor.options.clock.now() : null });
}

function stopTimer(editor: Editor): void {
  const { cell } = editor;
  if (cell.current.timer !== null) {
    clearTimeout(cell.current.timer);
    cell.current = { ...cell.current, timer: null };
  }
}

function flush(editor: Editor): void {
  stopTimer(editor);
  const { cell, options } = editor;
  const { draft } = cell.current;
  if (draft === null || draft.typed === draft.stored) {
    return;
  }
  const body = draft.typed;
  const previous = draft.stored;
  cell.current = { ...cell.current, draft: { ...draft, stored: body, saving: draft.saving + 1 } };
  rememberUnsaved(options.key, body);
  void options.write(body).then((result) => {
    settle(editor, body, previous, result);
  });
}

function change(editor: Editor, body: string): void {
  const { cell } = editor;
  const { draft } = cell.current;
  if (draft === null) {
    return;
  }
  stopTimer(editor);
  const timer = setTimeout(() => {
    flush(editor);
  }, editor.options.delayMs);
  cell.current = { ...cell.current, draft: { ...draft, typed: body }, timer };
  editor.showState({ ...UNSAVED, pending: true });
}

/** Follows the note live into the draft; the read state gates the field. */
function useLiveNote(editor: Editor): ReadState {
  const [read, setRead] = useState<ReadState>('loading');
  useEffect(() => {
    const subscription = liveQuery(() => editor.options.read()).subscribe({
      next: (note) => {
        receive(editor, snapshotOf(note));
        setRead('ready');
      },
      error: () => {
        logger.warn('The note of a repository could not be read.');
        setRead((current) => (current === 'ready' ? current : 'failed'));
      },
    });
    return () => {
      subscription.unsubscribe();
    };
  }, [editor]);
  return read;
}

/** Saves at once when the editor closes or the page is hidden or left. */
function useFlushOnLeave(editor: Editor): void {
  useEffect(() => {
    const now = (): void => {
      flush(editor);
    };
    const onVisibility = (): void => {
      if (document.visibilityState === 'hidden') {
        now();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', now);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', now);
      now();
    };
  }, [editor]);
}

export function useNoteDraft<K extends NoteKey>({
  noteKey,
  store,
  delayMs = NOTE_AUTOSAVE_MS,
  clock = systemClock,
}: NoteDraftOptions<K>) {
  const [text, setText] = useState('');
  const [state, setState] = useState<SaveState>(UNSAVED);
  const editor = useMemo<Editor>(
    () => ({
      options: {
        key: noteKey,
        read: () => store.get(noteKey),
        write: (body) => store.save(noteKey, body),
        delayMs,
        clock,
      },
      showText: setText,
      showState: setState,
      cell: { current: { draft: null, readDuringSave: null, timer: null } },
    }),
    [noteKey, store, delayMs, clock],
  );
  const read = useLiveNote(editor);
  useFlushOnLeave(editor);
  return {
    read,
    text,
    state,
    change: (body: string): void => {
      setText(body);
      change(editor, body);
    },
    flush: (): void => {
      flush(editor);
    },
  };
}
