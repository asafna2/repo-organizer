// The bulk area of the library column (FR-10, T6.08, Main.dc.html), between the controls and the
// grid: "select all shown" while the list shows anything, the bulk bar with its actions while
// something is selected, and the status of the last action with its Undo, which stays when the
// selection is cleared.
import { useMemo, useState, type ReactElement } from 'react';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import { CheckIcon } from '@/shared/ui/icons';
import { BulkActions } from './BulkActions';
import { BulkBar } from './BulkBar';
import { useBulkServices } from './bulk-services';
import { createUndoLog } from './undo-log';
import { UndoStatus, type BulkOutcome } from './UndoStatus';
import type { BulkSelection } from './use-bulk-selection';

export interface BulkAreaProps {
  readonly bulk: BulkSelection;
  /** The repositories the list shows, in its order. */
  readonly shown: readonly RepoView[];
  readonly now: number;
}

/** Selects every repository shown, or clears when all of them are selected. */
function SelectAll({ bulk }: { readonly bulk: BulkSelection }): ReactElement {
  const { t } = useT();
  return (
    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 self-start text-sm">
      <input
        type="checkbox"
        checked={bulk.allSelected}
        onChange={() => {
          if (bulk.allSelected) {
            bulk.clear();
          } else {
            bulk.selectAll();
          }
        }}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="flex size-[18px] flex-none items-center justify-center border-2 border-frame peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-frame"
      >
        {bulk.allSelected ? <CheckIcon className="size-3.5" /> : null}
      </span>
      <span>{t('bulk.selectAll')}</span>
    </label>
  );
}

/** The last outcome, and the undo of a local action from the status. */
function useOutcome() {
  const { t } = useT();
  const { db, deps } = useBulkServices();
  const [outcome, setOutcome] = useState<BulkOutcome | null>(null);
  const undo = (entryId: string): void => {
    void createUndoLog(db, deps)
      .undo(entryId)
      .then((result) => {
        setOutcome(
          result.success
            ? { kind: 'undone', restored: result.data.restored, stale: result.data.stale.length }
            : { kind: 'error', message: t(result.error.messageKey) },
        );
      });
  };
  return { outcome, setOutcome, undo };
}

export function BulkArea({ bulk, shown, now }: BulkAreaProps): ReactElement {
  const { outcome, setOutcome, undo } = useOutcome();
  const targets = useMemo(() => {
    const byId = new Map(shown.map((view) => [view.id, view]));
    return bulk.selectedIds.flatMap((id) => byId.get(id) ?? []);
  }, [shown, bulk.selectedIds]);
  return (
    <div className="flex flex-col gap-2.5">
      {shown.length === 0 ? null : <SelectAll bulk={bulk} />}
      {bulk.count === 0 ? null : (
        <BulkBar count={bulk.count} onClear={bulk.clear}>
          <BulkActions targets={targets} now={now} onOutcome={setOutcome} />
        </BulkBar>
      )}
      <UndoStatus outcome={outcome} onUndo={undo} />
    </div>
  );
}
