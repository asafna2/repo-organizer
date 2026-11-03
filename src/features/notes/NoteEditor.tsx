// T3.09, FR-04: the note of one repository. The text the user types is the editor's own state, so
// a save that comes back through the live views never moves the caret or drops a keystroke. It
// is saved 800 ms after the last change, and at once when the field loses the focus or the editor
// closes (another repository opens, the pane closes), so a pending change is never lost. A blank
// note deletes the stored one (note-store.ts). The field follows the direction of its text.
import { useCallback, useEffect, useId, useRef, useState, type ReactElement } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { NOTE_MAX_LENGTH, type NoteStore } from './note-store';

export const NOTE_AUTOSAVE_MS = 800;

export interface NoteEditorProps {
  readonly repoId: number;
  /** The stored note when the editor opens. */
  readonly initial: string;
  readonly store: Pick<NoteStore, 'save'>;
  readonly delayMs?: number;
}

interface SaveState {
  readonly pending: boolean;
  readonly error: MessageKey | null;
}

function useNoteAutosave(props: NoteEditorProps) {
  const { repoId, initial, store, delayMs = NOTE_AUTOSAVE_MS } = props;
  const typed = useRef(initial);
  const stored = useRef(initial);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(true);
  const [state, setState] = useState<SaveState>({ pending: false, error: null });

  const flush = useCallback(() => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    const body = typed.current;
    const previous = stored.current;
    if (body === previous) {
      return;
    }
    stored.current = body;
    void store.save(repoId, body).then((result) => {
      if (!result.success) {
        stored.current = previous;
      }
      if (mounted.current) {
        const pending = typed.current !== stored.current;
        setState({ pending, error: result.success ? null : result.error.messageKey });
      }
    });
  }, [repoId, store]);

  const change = (body: string): void => {
    typed.current = body;
    setState({ pending: true, error: null });
    if (timer.current !== null) {
      clearTimeout(timer.current);
    }
    timer.current = setTimeout(flush, delayMs);
  };

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      flush();
    };
  }, [flush]);

  return { state, change, flush };
}

export function NoteEditor(props: NoteEditorProps): ReactElement {
  const { t } = useT();
  const id = useId();
  const [text, setText] = useState(props.initial);
  const { state, change, flush } = useNoteAutosave(props);
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="font-display text-[19px]">
          {t('details.note')}
        </label>
        <span className="text-[12.5px] text-ink2">
          {t(state.pending ? 'note.saving' : 'note.saved')}
        </span>
      </div>
      <textarea
        id={id}
        dir="auto"
        rows={4}
        maxLength={NOTE_MAX_LENGTH}
        value={text}
        placeholder={t('note.placeholder')}
        onChange={(event) => {
          setText(event.target.value);
          change(event.target.value);
        }}
        onBlur={flush}
        className="min-h-[110px] w-full resize-y border-2 border-frame bg-bg px-3.5 py-3 leading-[1.6] text-ink"
      />
      {state.error === null ? null : (
        <p role="alert" className="text-sm font-bold text-danger">
          {t(state.error, { max: NOTE_MAX_LENGTH })}
        </p>
      )}
    </div>
  );
}
