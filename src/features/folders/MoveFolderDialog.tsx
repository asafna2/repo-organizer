// T4.17, FR-18: "Move to..." for one folder. It offers only the places a move may go
// (folder-tree.ts `moveTargets`): the top level and the folders that are not the folder, not one
// of its subfolders, and deep enough to keep the moved subtree within 4 levels (D41); the current
// parent is left out, since the folder is already there. The places read as an indented outline
// with call numbers. A name clash among the new siblings is refused by the store and shown.
import { useId, useState, type ReactElement } from 'react';
import { useLibraryServices } from '@/features/dashboard-ui/library-services';
import { useT } from '@/shared/i18n/use-t';
import { Dialog } from '@/shared/ui/Dialog';
import { useFolderInfo } from './folder-context';
import { folderErrorText } from './folder-messages';
import { MAX_FOLDER_DEPTH, moveTargets, type FolderNode } from './folder-tree';
import { PRIMARY, SECONDARY } from './folder-ui';

export interface MoveFolderDialogProps {
  readonly node: FolderNode;
  readonly onClose: () => void;
  /** After a successful move. */
  readonly onMoved?: () => void;
}

const PLACE =
  'flex min-h-11 cursor-pointer items-center gap-2.5 border-b border-line pe-3 last:border-b-0 has-checked:bg-inv has-checked:font-bold has-checked:text-inv';

function Place(props: {
  readonly id: string | null;
  readonly group: string;
  readonly checked: boolean;
  readonly onChoose: () => void;
}): ReactElement {
  const { t } = useT();
  const { tree, numbers } = useFolderInfo();
  const node = props.id === null ? undefined : tree.byId.get(props.id);
  return (
    <label className={PLACE} style={{ paddingInlineStart: 12 + ((node?.depth ?? 1) - 1) * 18 }}>
      <input
        type="radio"
        name={props.group}
        checked={props.checked}
        onChange={props.onChoose}
        className="size-4 flex-none"
      />
      {node === undefined ? (
        <span>{t('folders.move.top')}</span>
      ) : (
        <>
          <span className="font-mono text-xs">{numbers.get(node.folder.id)}</span>
          <span dir="auto" className="truncate">
            {node.folder.name}
          </span>
        </>
      )}
    </label>
  );
}

function useMove({ node, onClose, onMoved }: MoveFolderDialogProps) {
  const { t } = useT();
  const { tree } = useFolderInfo();
  const { stores } = useLibraryServices();
  const { id, parentId } = node.folder;
  const targets = moveTargets(tree, id).filter((target) => target !== parentId);
  const [choice, setChoice] = useState<string | null | undefined>(targets[0]);
  const [error, setError] = useState<string | null>(null);
  const move = (): void => {
    if (choice !== undefined) {
      void stores.folders.move(id, choice).then((result) => {
        if (result.success) {
          onMoved?.();
          onClose();
        } else {
          setError(folderErrorText(result.error, t));
        }
      });
    }
  };
  return { targets, choice, setChoice, error, move };
}

export function MoveFolderDialog(props: MoveFolderDialogProps): ReactElement {
  const { t } = useT();
  const group = useId();
  const { node, onClose } = props;
  const { name } = node.folder;
  const { targets, choice, setChoice, error, move } = useMove(props);
  return (
    <Dialog title={t('folders.move.title', { name })} onClose={onClose}>
      <p className="text-ink2">{t('folders.move.body', { max: MAX_FOLDER_DEPTH })}</p>
      {targets.length === 0 ? (
        <p>{t('folders.move.none')}</p>
      ) : (
        <fieldset className="flex flex-col border-[1.5px] border-frame">
          <legend className="sr-only">{t('folders.move.places')}</legend>
          {targets.map((target) => (
            <Place
              key={target ?? ''}
              {...{ id: target, group }}
              checked={choice === target}
              onChoose={() => {
                setChoice(target);
              }}
            />
          ))}
        </fieldset>
      )}
      {error === null ? null : (
        <p role="alert" className="text-[13.5px] font-bold text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={choice === undefined} onClick={move} className={PRIMARY}>
          {t('folders.move.submit')}
        </button>
        <button type="button" onClick={onClose} className={SECONDARY}>
          {t('folders.cancel')}
        </button>
      </div>
    </Dialog>
  );
}
