// T2.15, D52: the compact list mode, one row per repository, virtualized like the card grid. The
// whole row is a button that opens the details pane; the open row carries aria-current, and
// (try-out 2026-11-12) the active state with a bar at its start.
import { memo, useRef, type ReactElement } from 'react';
import { SelectBox } from '@/features/bulk/SelectBox';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import { ROW_HEIGHT } from './grid-layout';
import { itemSelection, type RepoGridProps } from './grid-props';
import { ROW_COLUMNS, RepoRow } from './RepoRow';
import { useGridNavigation } from './use-grid-navigation';
import { useListGeometry } from './use-list-geometry';
import { useRevealOpen } from './use-reveal-open';
import { useVirtualRows } from './use-virtual-rows';

const ROW_OVERSCAN = 10;

interface RowItemProps {
  readonly repo: RepoView;
  readonly index: number;
  readonly total: number;
  readonly top: number;
  readonly current: boolean;
  readonly tabbable: boolean;
  readonly now: number;
  readonly onOpen: (id: number) => void;
  readonly onFocusItem: (id: number) => void;
  /** Phase 6: in the bulk selection, and its select box (only in selection mode, NFR-04). */
  readonly selected: boolean;
  readonly onSelect: ((id: number, range: boolean) => void) | undefined;
  /** The hidden "Selected" text a selected row's button points to (review M4). */
  readonly describedBy: string | undefined;
}

/**
 * The highlight marks of a row (D50, states.css): a selected row takes the highlight on the row
 * and on its button; the open one (try-out 2026-11-12) on its button, in the active state. Only
 * those rows carry marks, so the other rows never meet the state rules (NFR-04).
 */
function rowMarks(selected: boolean, current: boolean) {
  return {
    row: selected ? 'selected' : undefined,
    button: selected ? 'selected' : current ? 'active' : undefined,
  } as const;
}

// The open row also gets a bar at its start, a cue that is not a color; its padding gives back
// the bar's width, so the columns stay in line.
const ROW_BUTTON =
  'flex h-full min-w-0 flex-1 cursor-pointer items-center pe-3 text-ink aria-[current=true]:border-s-4 aria-[current=true]:border-frame aria-[current=true]:ps-2 ps-3';

const RowItem = memo(function RowItem(props: RowItemProps): ReactElement {
  const { repo, index, onOpen, onFocusItem, onSelect } = props;
  const hl = rowMarks(props.selected, props.current);
  return (
    <li
      aria-setsize={props.total}
      aria-posinset={index + 1}
      data-selected={props.selected ? 'true' : undefined}
      data-state={props.current ? 'active' : undefined}
      data-hl={hl.row}
      className="absolute inset-x-0 flex border-b border-line"
      style={{ insetBlockStart: props.top, blockSize: ROW_HEIGHT }}
    >
      {onSelect === undefined ? null : (
        <SelectBox
          name={repo.fullName}
          selected={props.selected}
          onSelect={(range) => {
            onSelect(repo.id, range);
          }}
        />
      )}
      <button
        type="button"
        data-hl={hl.button}
        data-nav-index={index}
        tabIndex={props.tabbable ? 0 : -1}
        aria-describedby={props.selected ? props.describedBy : undefined}
        aria-current={props.current ? 'true' : undefined}
        onClick={() => {
          onFocusItem(repo.id);
          onOpen(repo.id);
        }}
        onFocus={() => {
          onFocusItem(repo.id);
        }}
        className={ROW_BUTTON}
      >
        <RepoRow repo={repo} now={props.now} />
      </button>
    </li>
  );
});

function ListHeader({ withSelect }: { readonly withSelect: boolean }): ReactElement {
  const { t } = useT();
  return (
    <div
      aria-hidden="true"
      className="flex min-h-10 border-b border-line bg-soft text-[12.5px] font-extrabold text-ink2"
    >
      {/* Phase 6: the column of the select boxes, in selection mode. */}
      {withSelect ? <span data-select-column="" className="w-11 flex-none" /> : null}
      <div className={`${ROW_COLUMNS} px-3`}>
        <span>{t('row.repo')}</span>
        <span className="hidden md:block">{t('row.language')}</span>
        <span className="hidden md:block">{t('row.stars')}</span>
        <span>{t('row.date')}</span>
      </div>
    </div>
  );
}

/**
 * The virtual rows and the keyboard movement between them; the row in the tab order stays. The
 * open row comes into view for an opening from elsewhere (use-reveal-open.ts).
 */
function useCompactRows(props: RepoGridProps) {
  const { repos, resetKey = '', currentId, revealKey = null, scrollEnd = 0 } = props;
  const listRef = useRef<HTMLUListElement>(null);
  const { width, offset } = useListGeometry(listRef);
  const nav = useGridNavigation({
    items: repos,
    columns: 1,
    rowSize: ROW_HEIGHT,
    listRef,
    resetKey,
  });
  const virtualizer = useVirtualRows({
    ...{ count: repos.length, rowSize: ROW_HEIGHT, overscan: ROW_OVERSCAN },
    ...{ offset, keepRow: nav.focusIndex, scrollPaddingEnd: scrollEnd },
  });
  const measured = width > 0;
  useRevealOpen({ virtualizer, repos, openId: currentId, revealKey, columns: 1, measured });
  return { listRef, offset, nav, virtualizer };
}

export function CompactList(props: RepoGridProps): ReactElement {
  const { repos, currentId, onOpen, now, selection } = props;
  const { t } = useT();
  const { listRef, offset, nav, virtualizer } = useCompactRows(props);

  return (
    <div className="border-[1.5px] border-card-border">
      <ListHeader withSelect={selection?.active === true} />
      <ul
        ref={listRef}
        aria-label={t('grid.label')}
        className="relative"
        style={{ blockSize: virtualizer.getTotalSize() }}
        onKeyDown={(event) => {
          if (selection?.onKey(event, repos) === true) {
            return;
          }
          const next = nav.move(event);
          if (next !== null) {
            virtualizer.scrollToIndex(next);
          }
        }}
      >
        {virtualizer.getVirtualItems().flatMap((row) => {
          const repo = repos[row.index];
          return repo === undefined
            ? []
            : [
                <RowItem
                  key={repo.id}
                  {...{ repo, now, onOpen }}
                  index={row.index}
                  total={repos.length}
                  top={row.start - offset}
                  current={repo.id === currentId}
                  tabbable={row.index === nav.focusIndex}
                  onFocusItem={nav.focusItem}
                  {...itemSelection(selection, repo.id)}
                />,
              ];
        })}
      </ul>
    </div>
  );
}
