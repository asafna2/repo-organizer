// T3.09, FR-04: the note of one repository. The text the user types is the editor's own state, so
// a save that comes back through the live note never moves the caret or drops a keystroke. It is
// saved 800 ms after the last change, and at once when the field loses the focus, the editor
// closes (another repository opens, the pane closes) or the page is hidden, so a pending change
// is never lost. A blank note deletes the stored one (note-store.ts). The field follows the
// direction of its text. Review H1: the note is read live per repository (use-note-draft.ts) and
// the field shows only after the first read. Review M4: a status region that stays on the page
// announces each finished save; errors are alerts.
import { useId, type ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { NOTE_MAX_LENGTH } from './note-store';
import { useNoteDraft, type NoteDraftOptions } from './use-note-draft';

export { NOTE_AUTOSAVE_MS } from './use-note-draft';

export type NoteEditorProps = NoteDraftOptions;

const FIELD =
  'min-h-[110px] w-full resize-y border-2 border-frame bg-bg px-3.5 py-3 leading-[1.6] text-ink';

export function NoteEditor(props: NoteEditorProps): ReactElement {
  const { t } = useT();
  const id = useId();
  const { read, text, state, change, flush } = useNoteDraft(props);
  const ready = read === 'ready';
  const announce = ready && state.saved && !state.pending && state.error === null;
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="font-display text-[19px]">
          {t('details.note')}
        </label>
        {ready ? (
          <span data-note-save="" className="text-[12.5px] text-ink2">
            {t(state.pending ? 'note.saving' : 'note.saved')}
          </span>
        ) : null}
      </div>
      {ready ? (
        <textarea
          id={id}
          dir="auto"
          rows={4}
          maxLength={NOTE_MAX_LENGTH}
          value={text}
          placeholder={t('note.placeholder')}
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
