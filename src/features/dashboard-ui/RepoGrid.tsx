// T2.15, D52, NFR-04: the repositories as a virtual grid of fixed-height index cards, or as the
// compact list. The page itself scrolls (a window virtualizer, D28); only the visible rows and a
// buffer of rows are in the DOM. Each card is absolutely placed with logical insets, so the grid
// mirrors itself right to left, and the column count follows the width of the list.
import { memo, useRef, type KeyboardEvent, type ReactElement } from 'react';
import { SelectBox } from '@/features/bulk/SelectBox';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import { CompactList } from './CompactList';
import { INDEX_CARD_LAYOUT, cardWidth, columnsFor, type CardLayout } from './grid-layout';
import { itemSelection, type CardState, type RepoGridProps } from './grid-props';
import { RepoCard } from './RepoCard';
import { useGridNavigation, type GridNavigation } from './use-grid-navigation';
import { useListGeometry } from './use-list-geometry';
import { useRevealOpen } from './use-reveal-open';
import { useVirtualRows } from './use-virtual-rows';

export type { RepoGridProps } from './grid-props';

const CARD_OVERSCAN_ROWS = 2;

interface CardItemProps {
  readonly repo: RepoView;
  readonly index: number;
  readonly total: number;
  readonly top: number;
  readonly start: number;
  readonly width: number;
  readonly current: boolean;
  readonly tabbable: boolean;
  readonly label: string;
  readonly now: number;
  readonly onOpen: (id: number) => void;
  readonly onFocusItem: (id: number) => void;
  /** Phase 6: in the bulk selection, and its select box (only in selection mode, NFR-04). */
  readonly selected: boolean;
  readonly onSelect: ((id: number, range: boolean) => void) | undefined;
  /** The hidden "Selected" text a selected card's button points to (review M4). */
  readonly describedBy: string | undefined;
  /** D64: draws the card; today's index card when left out. */
  readonly renderCard: RepoGridProps['renderCard'];
}

function IndexCard(repo: RepoView, state: CardState): ReactElement {
  return (
    <RepoCard
      repo={repo}
      now={state.now}
      selected={state.selected}
      lead={state.lead}
      active={state.current}
    />
  );
}

const CardItem = memo(function CardItem(props: CardItemProps): ReactElement {
  const { repo, index, top, start, width, onOpen, onFocusItem, onSelect } = props;
  const lead =
    onSelect === undefined ? undefined : (
      <SelectBox
        name={repo.fullName}
        selected={props.selected}
        onSelect={(range) => {
          onSelect(repo.id, range);
        }}
        className="-ms-3"
      />
    );
  return (
    <li
      aria-setsize={props.total}
      aria-posinset={index + 1}
      className="absolute"
      style={{ insetBlockStart: top, insetInlineStart: start, inlineSize: width }}
    >
      {(props.renderCard ?? IndexCard)(repo, {
        current: props.current,
        selected: props.selected,
        lead,
        now: props.now,
      })}
      {/* The open card is current on the button, which takes the focus (review M3). A click
          also puts it in the tab order, so closing the details returns there. */}
      <button
        type="button"
        data-nav-index={index}
        tabIndex={props.tabbable ? 0 : -1}
        aria-label={props.label}
        aria-describedby={props.selected ? props.describedBy : undefined}
        aria-current={props.current ? 'true' : undefined}
        onClick={() => {
          onFocusItem(repo.id);
          onOpen(repo.id);
        }}
        onFocus={() => {
          onFocusItem(repo.id);
        }}
        className="absolute inset-0 cursor-pointer"
      />
    </li>
  );
});

/** The list's keys: the selection keys first (Phase 6), then the movement between the items. */
function listKeyHandler(
  { repos, selection }: Pick<RepoGridProps, 'repos' | 'selection'>,
  nav: GridNavigation,
  scrollTo: (index: number) => void,
): (event: KeyboardEvent<HTMLUListElement>) => void {
  return (event) => {
    if (selection?.onKey(event, repos) === true) {
      return;
    }
    const next = nav.move(event);
    if (next !== null) {
      scrollTo(next);
    }
  };
}

/** The grid's columns, card width and row pitch for the list's width (D64: for its layout). */
function gridShape(width: number, layout: CardLayout) {
  const columns = columnsFor(width, layout);
  const itemWidth = cardWidth(width, columns, layout.gap);
  return { columns, itemWidth, rowSize: layout.height + layout.gap };
}

function CardGrid(props: RepoGridProps): ReactElement {
  const { repos, currentId, onOpen, now, resetKey = '', selection, revealKey = null } = props;
  const layout = props.layout ?? INDEX_CARD_LAYOUT;
  const { t } = useT();
  const listRef = useRef<HTMLUListElement>(null);
  const { width, offset } = useListGeometry(listRef);
  const { columns, itemWidth, rowSize } = gridShape(width, layout);
  const nav = useGridNavigation({ items: repos, columns, rowSize, listRef, resetKey });
  const virtualizer = useVirtualRows({
    ...{ count: Math.ceil(repos.length / columns), rowSize },
    ...{ overscan: CARD_OVERSCAN_ROWS, offset, keepRow: Math.floor(nav.focusIndex / columns) },
  });
  const onKeyDown = listKeyHandler(props, nav, (next) => {
    virtualizer.scrollToIndex(Math.floor(next / columns));
  });
  useRevealOpen({ virtualizer, repos, openId: currentId, revealKey, columns, measured: width > 0 });

  return (
    <ul
      ref={listRef}
      aria-label={t('grid.label')}
      className="relative"
      style={{ blockSize: Math.max(0, virtualizer.getTotalSize() - layout.gap) }}
      onKeyDown={onKeyDown}
    >
      {virtualizer
        .getVirtualItems()
        .flatMap((row) =>
          repos
            .slice(row.index * columns, (row.index + 1) * columns)
            .map((repo, column) => (
              <CardItem
                key={repo.id}
                {...{ repo, now, onOpen }}
                index={row.index * columns + column}
                total={repos.length}
                top={row.start - offset}
                start={column * (itemWidth + layout.gap)}
                width={itemWidth}
                current={repo.id === currentId}
                tabbable={row.index * columns + column === nav.focusIndex}
                label={t('card.open', { name: repo.fullName })}
                onFocusItem={nav.focusItem}
                {...itemSelection(selection, repo.id)}
                renderCard={props.renderCard}
              />
            )),
        )}
    </ul>
  );
}

export function RepoGrid(props: RepoGridProps): ReactElement {
  return props.mode === 'cards' ? <CardGrid {...props} /> : <CompactList {...props} />;
}
