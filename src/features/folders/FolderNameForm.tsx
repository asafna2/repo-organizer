// The small form that names a folder (T4.07, T4.16, T4.17): a new folder, a new subfolder or a
// new name. The field takes the folder's own direction; Enter submits, Escape or Cancel closes
// it without leaving the page's pane (the key stops here). A refused name is an alert that the
// field points to, and the field keeps what was typed.
import { useId, type KeyboardEvent, type ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { FIELD, PRIMARY, SECONDARY } from './folder-ui';

export interface FolderNameFormProps {
  /** The name of the form, for example "New folder". */
  readonly label: string;
  /** The label of the name field. */
  readonly fieldLabel: string;
  readonly submitLabel: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  /** Why the name was refused, as text; null when it was not. */
  readonly error: string | null;
  readonly onSubmit: () => void;
  readonly onCancel: () => void;
}

/** Escape cancels, and stops there so the details pane or a dialog stays open. */
function cancelOnEscape(cancel: () => void) {
  return (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      cancel();
    }
  };
}

export function FolderNameForm(props: FolderNameFormProps): ReactElement {
  const { t } = useT();
  const id = useId();
  const errorId = `${id}-error`;
  const { error } = props;
  return (
    <form
      noValidate
      aria-label={props.label}
      onSubmit={(event) => {
        event.preventDefault();
        props.onSubmit();
      }}
      className="flex flex-wrap gap-2"
    >
      <label htmlFor={id} className="sr-only">
        {props.fieldLabel}
      </label>
      <input
        id={id}
        autoFocus
        dir="auto"
        value={props.value}
        aria-invalid={error !== null}
        aria-describedby={error === null ? undefined : errorId}
        onChange={(event) => {
          props.onChange(event.target.value);
        }}
        onKeyDown={cancelOnEscape(props.onCancel)}
        className={`${FIELD} ${error === null ? 'border-frame' : 'border-danger'}`}
      />
      <button type="submit" className={PRIMARY}>
        {props.submitLabel}
      </button>
      <button type="button" onClick={props.onCancel} className={SECONDARY}>
        {t('folders.cancel')}
      </button>
      {error === null ? null : (
        <p id={errorId} role="alert" className="basis-full text-[13.5px] font-bold text-danger">
          {error}
        </p>
      )}
    </form>
  );
}
