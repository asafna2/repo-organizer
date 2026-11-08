// T3.09, FR-04: the note of one repository. The text the user types is the editor's own state, so
// a save that comes back through the live note never moves the caret or drops a keystroke. It is
// saved 800 ms after the last change, and at once when the field loses the focus, the editor
// closes (another repository opens, the pane closes) or the page is hidden, so a pending change
// is never lost. A blank note deletes the stored one (note-store.ts). The field follows the
// direction of its text. Review H1: the note is read live per repository (use-note-draft.ts) and
// the field shows only after the first read. Review M4: a status region that stays on the page
// announces each finished save; errors are alerts. Try-out 2026-11-08: the line beside the label
// hints that the note saves itself before any typing, says "Saving…" while a change waits, and
// after each save confirms it with a check and the time, so nobody looks for a save button.
// Round 2: a folder's note is the same field (NoteField), with its own store and hint.
import { useId, type ReactElement } from 'react';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { CheckIcon } from '@/shared/ui/icons';
import { formatClockTime } from '@/shared/time/clock-time';
import { useTextDirection } from '@/shared/text/use-text-direction';
import type { Clock } from '@/shared/time/clock';
import type { NoteKey } from './note-draft';
import { NOTE_MAX_LENGTH, type NoteStore } from './note-store';
import { useNoteDraft, type NoteDraftOptions, type SaveState } from './use-note-draft';

export { NOTE_AUTOSAVE_MS } from './use-note-draft';

export interface NoteFieldProps<K extends NoteKey> extends NoteDraftOptions<K> {
  /** The message of the hint inside the empty field. */
  readonly placeholderKey: MessageKey;
}

export interface NoteEditorProps {
  readonly repoId: number;
  readonly store: Pick<NoteStore, 'get' | 'save'>;
  readonly delayMs?: number;
  readonly clock?: Clock;
}

const FIELD =
  'min-h-[110px] w-full resize-y border-2 border-frame bg-bg px-3.5 py-3 leading-[1.6] text-ink';

/** How the note is saved: a hint, "Saving…", or the confirmation of the last save. */
function SaveLine({ state }: { readonly state: SaveState }): ReactElement {
  const { t, locale } = useT();
  if (!state.pending && state.saved && state.savedAt !== null) {
    return (
      <span
        data-note-save=""
        className="inline-flex items-center gap-1 text-[12.5px] font-bold text-ink"
      >
        <CheckIcon className="size-3.5 flex-none" />
        <span>{t('note.savedAt', { time: formatClockTime(state.savedAt, locale) })}</span>
      </span>
    );
  }
  return (
    <span data-note-save="" className="text-[12.5px] text-ink2">
      {t(state.pending ? 'note.saving' : 'note.hint')}
    </span>
  );
}

/** The field of a note, a repository's or a folder's, with how it is saved. */
export function NoteField<K extends NoteKey>(props: NoteFieldProps<K>): ReactElement {
  const { t } = useT();
  const id = useId();
  const { read, text, state, change, flush } = useNoteDraft(props);
  // Round 2 (#14): the letters of the note decide its direction, not its first one.
  const textDir = useTextDirection(text);
  const ready = read === 'ready';
  const announce = ready && state.saved && !state.pending && state.error === null;
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="font-display text-[19px]">
          {t('details.note')}
        </label>
        {ready ? <SaveLine state={state} /> : null}
      </div>
      {ready ? (
        <textarea
          id={id}
          dir={textDir}
          rows={4}
          maxLength={NOTE_MAX_LENGTH}
          value={text}
          placeholder={t(props.placeholderKey)}
          onChange={(event) => {
            change(event.target.value);
          }}
          onBlur={flush}
          className={FIELD}
        />
      ) : null}
      {read === 'failed' ? (
        <p role="alert" className="text-sm font-bold text-danger">
          {t('errors.notes.read')}
        </p>
      ) : null}
      {state.error === null ? null : (
        <p role="alert" className="text-sm font-bold text-danger">
          {t(state.error, { max: NOTE_MAX_LENGTH })}
        </p>
      )}
      <p role="status" className="sr-only">
        {announce ? t('note.announce.saved') : ''}
      </p>
    </div>
  );
}

/** T3.09: the note of one repository. */
export function NoteEditor({ repoId, ...rest }: NoteEditorProps): ReactElement {
  return <NoteField noteKey={repoId} placeholderKey="note.placeholder" {...rest} />;
}
