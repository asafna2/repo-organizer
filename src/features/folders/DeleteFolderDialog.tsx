// T4.17, D42: asks before a folder is deleted, and says what happens: its direct subfolders move
// up one level (with " (2)" if a name is taken there), its links go, and its repositories stay in
// the library; they only leave this folder. Nothing is deleted on GitHub. Phase 4 review M3: it is
// an alert dialog described by that text, and Cancel takes the focus first, so a repeated Enter on
// the folder's Delete action cannot confirm at once.
import { useRef, useState, type ReactElement } from 'react';
import { useLibraryServices } from '@/features/dashboard-ui/library-services';
import { useT } from '@/shared/i18n/use-t';
import { Dialog } from '@/shared/ui/Dialog';
import { folderErrorText } from './folder-messages';
import type { FolderNode } from './folder-tree';
import { SECONDARY } from './folder-ui';

export interface DeleteFolderDialogProps {
  readonly node: FolderNode;
  readonly onClose: () => void;
  /** After the folder was deleted. */
  readonly onDeleted: () => void;
}

export function DeleteFolderDialog(props: DeleteFolderDialogProps): ReactElement {
  const { t } = useT();
  const { stores } = useLibraryServices();
  const { node, onClose, onDeleted } = props;
  const [error, setError] = useState<string | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const remove = (): void => {
    void stores.folders.remove(node.folder.id).then((result) => {
      if (result.success) {
        onDeleted();
      } else {
        setError(folderErrorText(result.error, t));
      }
    });
  };
  // Data loss found in the user's testing (2026-11-08): a folder's note goes with the folder.
  const noted = (node.folder.description ?? '').trim() !== '';
  const body = t('folders.delete.body');
  return (
    <Dialog
      title={t('folders.delete.title', { name: node.folder.name })}
      description={noted ? `${body} ${t('folders.delete.bodyNote')}` : body}
      role="alertdialog"
      initialFocus={cancel}
      onClose={onClose}
    >
      {error === null ? null : (
        <p role="alert" className="text-[13.5px] font-bold text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={remove}
          className="min-h-11 flex-none cursor-pointer border-2 border-transparent bg-danger px-4 font-bold text-on-danger"
        >
          {t('folders.delete.confirm')}
        </button>
        <button ref={cancel} type="button" onClick={onClose} className={SECONDARY}>
          {t('folders.cancel')}
        </button>
      </div>
    </Dialog>
  );
}
