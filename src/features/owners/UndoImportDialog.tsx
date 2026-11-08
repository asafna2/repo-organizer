// The confirmation of an owner import's undo (T7.23). Data loss found in the user's testing
// (2026-11-08): "ביטול הייבוא" read as "cancel" and undid the proveskit import at once, with the
// folder and the note the user wrote in it. Now the card's button says what it does and ends with
// an ellipsis, and this alert dialog says what goes: the repositories saved by the import, the
// stars it added, and its folder only when the person left it as the import made it (no note, no
// change since; undo-import.ts). Keeping the import, the focused choice, sends nothing.
import { useRef, type ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import type { ImportStatusView } from '@/shared/messaging/protocol-owners';
import { Dialog } from '@/shared/ui/Dialog';

export interface UndoImportDialogProps {
  readonly login: string;
  readonly status: ImportStatusView;
  readonly onConfirm: () => void;
  readonly onClose: () => void;
}

const CONFIRM =
  'min-h-11 flex-none cursor-pointer border-2 border-transparent bg-danger px-4 font-bold text-on-danger';
const KEEP =
  'min-h-11 flex-none cursor-pointer border-2 border-frame bg-bg px-4 font-bold text-ink';

export function UndoImportDialog(props: UndoImportDialogProps): ReactElement {
  const { t } = useT();
  const keep = useRef<HTMLButtonElement>(null);
  const { login, status } = props;
  const { saveDone, starDone } = status.counts;
  const lines = [
    ...(saveDone > 0 ? [t('ownerImport.undoConfirm.saves', { count: saveDone, login })] : []),
    ...(starDone > 0 ? [t('ownerImport.undoConfirm.stars', { count: starDone })] : []),
    ...(status.createdFolders > 0 ? [t('ownerImport.undoConfirm.folder', { login })] : []),
  ];
  return (
    <Dialog
      title={t('ownerImport.undoConfirm.title', { login })}
      description={lines.join(' ')}
      role="alertdialog"
      initialFocus={keep}
      onClose={props.onClose}
    >
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={props.onConfirm} className={CONFIRM}>
          {t('ownerImport.undo')}
        </button>
        <button ref={keep} type="button" onClick={props.onClose} className={KEEP}>
          {t('ownerImport.undoKeep')}
        </button>
      </div>
    </Dialog>
  );
}
