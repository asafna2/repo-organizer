// The bulk area of the library column (FR-10, T6.08, Main.dc.html), between the controls and the
// grid: the "Select" toggle of selection mode (NFR-04: the cards and rows show their select boxes
// only then) and "select all shown" while the list shows anything, with the lasting link to the
// undo history (D21) at the end of their row; the bulk bar with its actions while something is
// selected; and the status of the last action with its Undo, which stays when the selection is
// cleared.
import { useMemo, useState, type ReactElement } from 'react';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import { CheckIcon } from '@/shared/ui/icons';
import { BulkActions } from './BulkActions';
import { BulkBar } from './BulkBar';
import { useBulkRuns, WithBulkRuns } from './BulkRunProvider';
import { HISTORY_ROUTE, UndoStatus } from './UndoStatus';
import type { BulkSelection } from './use-bulk-selection';

export interface BulkAreaProps {
  readonly bulk: BulkSelection;
  /** The repositories the list shows, in its order. */
  readonly shown: readonly RepoView[];
  readonly now: number;
  /**
   * D64: the new look draws "Select" in its filter bar and the history link in its top menu; here it
   * keeps "select all shown" while selecting, the bar, the status and the speech.
   */
  readonly variant?: 'new';
}

/**
 * Selection mode, pressed while it is on (inverted like the view toggle: the highlight is kept
 * for its three states, D50). Turning it off clears the selection.
 */
function SelectModeToggle({ bulk }: { readonly bulk: BulkSelection }): ReactElement {
  const { t } = useT();
  return (
    <button
      type="button"
      data-bulk-mode=""
      aria-pressed={bulk.selecting}
      onClick={bulk.toggleSelecting}
      className="inline-flex min-h-11 cursor-pointer items-center border-2 border-frame bg-bg px-3.5 font-bold text-ink aria-pressed:bg-inv aria-pressed:text-inv"
    >
      {t('bulk.mode')}
    </button>
  );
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

/** The lasting way to the undo history (D21), also after a reload. */
function HistoryLink(): ReactElement {
  const { t } = useT();
  return (
    <a
      href={`#${HISTORY_ROUTE}`}
      className="ms-auto inline-flex min-h-11 items-center text-sm font-bold text-ink underline underline-offset-4"
    >
      {t('bulk.undo.history')}
    </a>
  );
}

/**
 * Review M4: what a screen reader hears of the selection, in a status that is always there (one
 * that appears with its text already in it is not announced): the count, or that it was cleared.
 */
function useSelectionAnnouncement(count: number): string {
  const { t } = useT();
  const [announced, setAnnounced] = useState({ count: 0, text: '' });
  if (announced.count !== count) {
    setAnnounced({
      count,
      text: count > 0 ? t('bulk.selected', { count }) : t('bulk.selection.cleared'),
    });
  }
  return announced.text;
}

/** The lasting parts of the selection: its status, the "Selected" text and the keys (M4). */
function SelectionSpeech({ bulk }: { readonly bulk: BulkSelection }): ReactElement {
  const { t } = useT();
  const announcement = useSelectionAnnouncement(bulk.count);
  return (
    <>
      <p role="status" data-bulk-selection="" className="sr-only">
        {announcement}
      </p>
      <span id={bulk.selectedTextId} hidden>
        {t('bulk.selected.item')}
      </span>
      {bulk.selecting ? <p className="text-[13px] text-ink2">{t('bulk.keys')}</p> : null}
    </>
  );
}

/** The row over the bar: "Select", "select all shown" and the history link (D64: less). */
function BulkRow({ bulk, shown, variant }: BulkAreaProps): ReactElement | null {
  if (variant === 'new') {
    return bulk.selecting && shown.length > 0 ? <SelectAll bulk={bulk} /> : null;
  }
  return (
    <div className="flex flex-wrap items-center gap-x-4">
      {shown.length === 0 ? null : (
        <>
          <SelectModeToggle bulk={bulk} />
          <SelectAll bulk={bulk} />
        </>
      )}
      <HistoryLink />
    </div>
  );
}

function BulkAreaBody(props: BulkAreaProps): ReactElement {
  const { bulk, shown, now } = props;
  // The runs on GitHub and the status are the page's (review H1): the bar goes when the
  // selection empties, and the whole area when the route changes.
  const runs = useBulkRuns();
  const targets = useMemo(() => {
    const byId = new Map(shown.map((view) => [view.id, view]));
    return bulk.selectedIds.flatMap((id) => byId.get(id) ?? []);
  }, [shown, bulk.selectedIds]);
  return (
    <div className="flex flex-col gap-2.5">
      <BulkRow {...props} />
      <SelectionSpeech bulk={bulk} />
      {bulk.count === 0 ? null : (
        <BulkBar count={bulk.count} onClear={bulk.clear}>
          <BulkActions
            targets={targets}
            now={now}
            onOutcome={runs.setStatus}
            onUnstar={runs.unstar}
          />
        </BulkBar>
      )}
      <UndoStatus outcome={runs.status} onUndo={runs.undo} />
    </div>
  );
}

export function BulkArea(props: BulkAreaProps): ReactElement {
  return (
    <WithBulkRuns>
      <BulkAreaBody {...props} />
    </WithBulkRuns>
  );
}
