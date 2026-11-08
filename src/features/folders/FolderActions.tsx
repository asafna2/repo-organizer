// T4.16, T4.17, FR-18: the actions of a folder in its head, as one group of buttons: a new
// subfolder (unavailable on level 4, with the reason under it), a new name, "Move to..." and
// delete. Every action works from the keyboard alone; a form opens under the buttons and gives
// the focus back to its button when it closes, and a dialog does the same. A new subfolder opens
// at once, with its parent opened in the sidebar tree; after a deletion the parent folder (or the
// library) is shown.
import { useId, useRef, useState, type ReactElement, type RefObject } from 'react';
import { useLibraryServices } from '@/features/dashboard-ui/library-services';
import type { Folder } from '@/shared/db/types';
import { useT } from '@/shared/i18n/use-t';
import { EditIcon, FolderPlusIcon, TrashIcon } from '@/shared/ui/icons';
import { useFolderInfo } from './folder-context';
import { folderErrorText } from './folder-messages';
import { folderRoute } from './folder-routes';
import { MAX_FOLDER_DEPTH, canAddSubfolder, type FolderNode } from './folder-tree';
import { DeleteFolderDialog } from './DeleteFolderDialog';
import { FolderNameForm } from './FolderNameForm';
import { MoveFolderDialog } from './MoveFolderDialog';
import { useNewFolder } from './NewFolderForm';
import { useCollapsedFolders } from './use-collapsed-folders';

export interface FolderActionsProps {
  readonly node: FolderNode;
  /** Goes to another route of the dashboard. */
  readonly onNavigate: (route: string) => void;
}

const ACTION =
  'inline-flex min-h-11 cursor-pointer items-center gap-2 border-2 border-frame bg-bg px-4 font-bold text-ink disabled:cursor-default disabled:border-line disabled:text-ink3';
/** A form or a note under the row of buttons. */
const BELOW = 'order-1 basis-full';

/** A new subfolder opens at once, with its parent opened in the sidebar tree. */
function useSubfolder(
  { node, onNavigate }: FolderActionsProps,
  opener: RefObject<HTMLButtonElement | null>,
) {
  const { t } = useT();
  const { setExpanded } = useCollapsedFolders();
  const onCreated = (folder: Folder): void => {
    setExpanded(node.folder.id, true);
    onNavigate(folderRoute(folder.id));
  };
  return useNewFolder({ parentId: node.folder.id, label: t('folders.newSub'), onCreated }, opener);
}

function SubfolderAction(props: FolderActionsProps): ReactElement {
  const { t } = useT();
  const hintId = useId();
  const { tree } = useFolderInfo();
  const opener = useRef<HTMLButtonElement>(null);
  const label = t('folders.newSub');
  const form = useSubfolder(props, opener);
  const blocked = !canAddSubfolder(tree, props.node.folder.id);
  return (
    <>
      <button
        ref={opener}
        type="button"
        disabled={blocked}
        aria-expanded={form.open}
        aria-describedby={blocked ? hintId : undefined}
        onClick={() => {
          form.setOpen(!form.open);
        }}
        className={ACTION}
      >
        <FolderPlusIcon className="size-[17px]" />
        <span>{label}</span>
      </button>
      {blocked ? (
        <p id={hintId} className={`${BELOW} text-sm text-ink2`}>
          {t('folders.newSub.blocked', { max: MAX_FOLDER_DEPTH })}
        </p>
      ) : null}
      {form.open ? (
        <div className={BELOW}>
          <FolderNameForm
            {...{ label, value: form.name, error: form.errorText }}
            fieldLabel={t('folders.new.name')}
            submitLabel={t('folders.new.create')}
            onChange={form.setName}
            onSubmit={form.submit}
            onCancel={form.close}
          />
        </div>
      ) : null}
    </>
  );
}

function useRename(node: FolderNode, opener: RefObject<HTMLButtonElement | null>) {
  const { t } = useT();
  const { stores } = useLibraryServices();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(node.folder.name);
  const [error, setError] = useState<string | null>(null);
  const close = (): void => {
    setOpen(false);
    setError(null);
    opener.current?.focus();
  };
  const submit = (): void => {
    void stores.folders.rename(node.folder.id, name).then((result) => {
      if (result.success) {
        close();
      } else {
        setError(folderErrorText(result.error, t));
      }
    });
  };
  const toggle = (): void => {
    setName(node.folder.name);
    setError(null);
    setOpen(!open);
  };
  return { open, name, setName, error, close, submit, toggle };
}

function RenameAction({ node }: Pick<FolderActionsProps, 'node'>): ReactElement {
  const { t } = useT();
  const opener = useRef<HTMLButtonElement>(null);
  const { open, name, setName, error, close, submit, toggle } = useRename(node, opener);
  return (
    <>
      <button ref={opener} type="button" aria-expanded={open} onClick={toggle} className={ACTION}>
        <EditIcon className="size-4" />
        <span>{t('folders.rename')}</span>
      </button>
      {open ? (
        <div className={BELOW}>
          <FolderNameForm
            {...{ value: name, error }}
            label={t('folders.rename')}
            fieldLabel={t('folders.rename.name')}
            submitLabel={t('folders.rename.save')}
            onChange={setName}
            onSubmit={submit}
            onCancel={close}
          />
        </div>
      ) : null}
    </>
  );
}

function DialogActions({ node, onNavigate }: FolderActionsProps): ReactElement {
  const { t } = useT();
  const [dialog, setDialog] = useState<'move' | 'delete' | null>(null);
  const close = (): void => {
    setDialog(null);
  };
  const parentId = node.folder.parentId;
  return (
    <>
      <button type="button" onClick={() => setDialog('move')} className={ACTION}>
        {t('folders.move')}
      </button>
      <button type="button" onClick={() => setDialog('delete')} className={`${ACTION} text-danger`}>
        <TrashIcon className="size-4" />
        <span>{t('folders.delete')}</span>
      </button>
      {dialog === 'move' ? <MoveFolderDialog node={node} onClose={close} /> : null}
      {dialog === 'delete' ? (
        <DeleteFolderDialog
          node={node}
          onClose={close}
          onDeleted={() => {
            onNavigate(parentId === null ? '/' : folderRoute(parentId));
          }}
        />
      ) : null}
    </>
  );
}

export function FolderActions(props: FolderActionsProps): ReactElement {
  const { t } = useT();
  return (
    <div
      role="group"
      aria-label={t('folders.actions')}
      className="flex flex-wrap items-start gap-2"
    >
      <SubfolderAction {...props} />
      <RenameAction node={props.node} />
      <DialogActions {...props} />
    </div>
  );
}
