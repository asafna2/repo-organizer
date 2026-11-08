// T4.07, T4.16: makes a folder in place: a top-level folder from the sidebar, or a subfolder from
// the folder view's header. The button opens a small form (FolderNameForm); Enter creates the
// folder, Escape or Cancel closes the form and gives the focus back to the button. A refused name
// (empty, too long, or a sibling's name, PRD 3.3) is an alert, and the field keeps the text. The
// new folder is announced.
import { useRef, useState, type ReactElement, type RefObject } from 'react';
import { useLibraryServices } from '@/features/dashboard-ui/library-services';
import type { Folder } from '@/shared/db/types';
import { useT } from '@/shared/i18n/use-t';
import { FolderPlusIcon } from '@/shared/ui/icons';
import { folderErrorText } from './folder-messages';
import type { FolderError } from './folder-store';
import { FolderNameForm } from './FolderNameForm';

export interface NewFolderFormProps {
  /** Null: a top-level folder. */
  readonly parentId: string | null;
  /** The text of the button that opens the form; it names the form too. */
  readonly label: string;
  readonly onCreated?: (folder: Folder) => void;
}

/** The state of a new-folder form; the folder head's "New subfolder" shares it (T4.16). */
export function useNewFolder(
  props: NewFolderFormProps,
  opener: RefObject<HTMLButtonElement | null>,
) {
  const { t } = useT();
  const { stores } = useLibraryServices();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<FolderError | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const close = (): void => {
    setOpen(false);
    setName('');
    setError(null);
    opener.current?.focus();
  };
  const submit = (): void => {
    void stores.folders.create({ name, parentId: props.parentId }).then((result) => {
      if (!result.success) {
        setError(result.error);
        return;
      }
      setAnnouncement(t('folders.created', { name: result.data.name }));
      close();
      props.onCreated?.(result.data);
    });
  };
  const errorText = error === null ? null : folderErrorText(error, t);
  return { open, setOpen, name, setName, errorText, announcement, close, submit };
}

export function NewFolderForm(props: NewFolderFormProps): ReactElement {
  const { t } = useT();
  const opener = useRef<HTMLButtonElement>(null);
  const form = useNewFolder(props, opener);
  return (
    <div className="flex flex-col gap-2">
      <button
        ref={opener}
        type="button"
        aria-expanded={form.open}
        onClick={() => {
          form.setOpen(!form.open);
        }}
        className="inline-flex min-h-11 cursor-pointer items-center gap-2 self-start border-2 border-frame bg-bg px-4 font-bold text-ink"
      >
        <FolderPlusIcon className="size-[17px]" />
        <span>{props.label}</span>
      </button>
      {form.open ? (
        <FolderNameForm
          label={props.label}
          fieldLabel={t('folders.new.name')}
          submitLabel={t('folders.new.create')}
          value={form.name}
          onChange={form.setName}
          error={form.errorText}
          onSubmit={form.submit}
          onCancel={form.close}
        />
      ) : null}
      <p role="status" className="sr-only">
        {form.announcement}
      </p>
    </div>
  );
}
