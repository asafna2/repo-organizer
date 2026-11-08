// The folder picker of the bulk bar (T6.08, FR-18): the page's folder tree in the tree picker of
// the details pane, where one folder is chosen, then "add to it" or "take out of it" goes to the
// preview.
import { useState, type ReactElement } from 'react';
import { useFolderInfo } from '@/features/folders/folder-context';
import { FolderTreePicker, NoFolders } from '@/features/folders/FolderTreePicker';
import { PRIMARY, SECONDARY } from '@/features/folders/folder-ui';
import { useT } from '@/shared/i18n/use-t';
import { Dialog } from '@/shared/ui/Dialog';
import { usePickerPlan, type PickerProps } from './BulkTagDialog';

const BUTTON_STATE = 'disabled:cursor-default disabled:opacity-60';

function FolderButtons(props: {
  readonly chosen: string | null;
  readonly onGo: (kind: 'addFolder' | 'removeFolder', folderId: string) => void;
  readonly onClose: () => void;
}): ReactElement {
  const { t } = useT();
  const { chosen, onGo } = props;
  const go = (kind: 'addFolder' | 'removeFolder') => () => {
    if (chosen !== null) {
      onGo(kind, chosen);
    }
  };
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        disabled={chosen === null}
        onClick={go('addFolder')}
        className={`${PRIMARY} ${BUTTON_STATE}`}
      >
        {t('bulk.folder.add')}
      </button>
      <button
        type="button"
        disabled={chosen === null}
        onClick={go('removeFolder')}
        className={`${SECONDARY} ${BUTTON_STATE}`}
      >
        {t('bulk.folder.remove')}
      </button>
      <button type="button" onClick={props.onClose} className={SECONDARY}>
        {t('bulk.cancel')}
      </button>
    </div>
  );
}

export function BulkFolderDialog(props: PickerProps): ReactElement {
  const { t } = useT();
  const { tree } = useFolderInfo();
  const [chosen, setChosen] = useState<string | null>(null);
  const { error, go } = usePickerPlan(props);
  return (
    <Dialog title={t('bulk.folder.title', { count: props.targets.length })} onClose={props.onClose}>
      {tree.byId.size === 0 ? (
        <NoFolders />
      ) : (
        <FolderTreePicker
          label={t('bulk.folder.tree')}
          single
          checked={chosen === null ? [] : [chosen]}
          onToggle={(id, checked) => {
            setChosen(checked ? id : null);
          }}
        />
      )}
      {error === null ? null : (
        <p role="alert" className="text-[13.5px] font-bold text-danger">
          {error}
        </p>
      )}
      <FolderButtons
        chosen={chosen}
        onGo={(kind, folderId) => {
          go({ kind, folderId });
        }}
        onClose={props.onClose}
      />
    </Dialog>
  );
}
