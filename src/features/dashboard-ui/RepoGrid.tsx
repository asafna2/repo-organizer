// T2.15, D52, NFR-04: the repositories as a virtual grid of fixed-height index cards, or as the
// compact list. The page itself scrolls (a window virtualizer, D28); only the visible rows and a
// buffer of rows are in the DOM. Each card is absolutely placed with logical insets, so the grid
// mirrors itself right to left, and the column count follows the width of the list. D64 (S5): the
// first card may take two cells (the reminder of today), and a card may show actions over itself,
// after its button in the tab order; the grid tells each card whether the pointer is over it.
import {
  memo,
  useRef,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from 'react';
import { SelectBox } from '@/features/bulk/SelectBox';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import { CompactList } from './CompactList';
import {
  INDEX_CARD_LAYOUT,
  cardWidth,
  cellOf,
  columnsFor,
  gridCells,
  rowCount,
  rowItems,
  rowOf,
  type CardLayout,
  type GridCells,
} from './grid-layout';
import { itemSelection, type CardState, type RepoGridProps } from './grid-props';
import { RepoCard } from './RepoCard';
import { useGridNavigation, type GridNavigation } from './use-grid-navigation';
import { useHoveredItem } from './use-hovered-item';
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
  /** S5: the card takes two cells and draws its own actions. */
  readonly wide: boolean;
  readonly hovered: boolean;
  readonly renderActions: RepoGridProps['renderActions'];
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

/** The card's button: it opens the details, and is the grid's stop for the arrows and Tab. */
function CardButton(props: CardItemProps & { readonly onActivate: () => void }): ReactElement {
  const { index, onActivate } = props;
  // The open card is current on the button, which takes the focus (review M3). A click also
  // puts it in the tab order, so closing the details returns there.
  return (
    <button
      type="button"
      data-nav-index={index}
      tabIndex={props.tabbable ? 0 : -1}
      aria-label={props.label}
      aria-describedby={props.selected ? props.describedBy : undefined}
      aria-current={props.current ? 'true' : undefined}
      onClick={() => {
        onActivate();
        props.onOpen(props.repo.id);
      }}
      onFocus={onActivate}
      className="absolute inset-0 cursor-pointer"
    />
  );
}

/** The select box of the bulk selection, in selection mode. */
function selectLead(props: CardItemProps): ReactNode {
  const { repo, onSelect } = props;
  return onSelect === undefined ? undefined : (
    <SelectBox
      name={repo.fullName}
      selected={props.selected}
      onSelect={(range) => {
        onSelect(repo.id, range);
      }}
      className="-ms-3"
    />
  );
}

const CardItem = memo(function CardItem(props: CardItemProps): ReactElement {
  const { repo, index, top, start, width, onFocusItem } = props;
  const state: CardState = {
    ...{ current: props.current, selected: props.selected, now: props.now },
    ...{ wide: props.wide, tabbable: props.tabbable, hovered: props.hovered },
    lead: selectLead(props),
    focusItem: () => {
      onFocusItem(repo.id);
    },
  };
  // A grid that draws its own cards (the new look) lays each card's button first, under the card:
  // its slot never changes with the card's width, so a card turning wide keeps the focus (review
  // X), and Tab goes to the card, then to what the card draws (review N). Today's cards keep
  // main's order, the button over the card.
  const under = props.renderCard !== undefined;
  const button = <CardButton {...props} onActivate={state.focusItem} />;
  return (
    <li
      aria-setsize={props.total}
      aria-posinset={index + 1}
      className="absolute"
      style={{ insetBlockStart: top, insetInlineStart: start, inlineSize: width }}
    >
      {under ? button : null}
      {(props.renderCard ?? IndexCard)(repo, state)}
      {under ? null : button}
      {props.renderActions?.(repo, state)}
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
function gridShape(width: number, layout: CardLayout, wideFirst: boolean) {
  const columns = columnsFor(width, layout);
  const itemWidth = cardWidth(width, columns, layout.gap);
  const cells = gridCells(columns, wideFirst);
  return { itemWidth, pitch: itemWidth + layout.gap, rowSize: layout.height + layout.gap, cells };
}

/** Where a card sits in its row, and how wide it is (S5: two cells and the gap between). */
function placeOf(index: number, row: number, cells: GridCells, pitch: number, itemWidth: number) {
  const column = cellOf(index, cells) - row * cells.columns;
  const wide = cells.wide && index === 0;
  return { start: column * pitch, width: wide ? pitch + itemWidth : itemWidth, wide };
}

/** The grid's state: its shape, the keyboard, the virtual rows and the card under the pointer. */
function useCardGrid(props: RepoGridProps, listRef: RefObject<HTMLUListElement | null>) {
  const { repos, currentId, resetKey = '', revealKey = null } = props;
  const layout = props.layout ?? INDEX_CARD_LAYOUT;
  const { width, offset } = useListGeometry(listRef);
  const shape = gridShape(width, layout, props.wideFirst === true);
  const { cells, rowSize } = shape;
  const { columns, wide } = cells;
  const nav = useGridNavigation({ items: repos, columns, rowSize, listRef, resetKey, wide });
  const virtualizer = useVirtualRows({
    ...{ count: rowCount(repos.length, cells), rowSize },
    ...{ overscan: CARD_OVERSCAN_ROWS, offset, keepRow: rowOf(nav.focusIndex, cells) },
    scrollPaddingEnd: props.scrollEnd ?? 0,
  });
  const onKeyDown = listKeyHandler(props, nav, (next) => {
    virtualizer.scrollToIndex(rowOf(next, cells));
  });
  const reveal = { openId: currentId, revealKey, columns, measured: width > 0, wide };
  useRevealOpen({ virtualizer, repos, ...reveal });
  const hover = useHoveredItem(repos, props.renderActions !== undefined);
  return { ...shape, gap: layout.gap, offset, nav, virtualizer, onKeyDown, hover };
}

function CardGrid(props: RepoGridProps): ReactElement {
  const { repos, currentId, onOpen, now, selection } = props;
  const { t } = useT();
  const listRef = useRef<HTMLUListElement>(null);
  const grid = useCardGrid(props, listRef);
  const { cells, nav, virtualizer, hover, offset, pitch, itemWidth } = grid;
  return (
    <ul
      ref={listRef}
      aria-label={t('grid.label')}
      className="relative"
      style={{ blockSize: Math.max(0, virtualizer.getTotalSize() - grid.gap) }}
      onKeyDown={grid.onKeyDown}
      {...hover.listeners}
    >
      {virtualizer.getVirtualItems().flatMap((row) => {
        const [first, end] = rowItems(row.index, repos.length, cells);
        return repos.slice(first, end).map((repo, offsetInRow) => {
          const index = first + offsetInRow;
          return (
            <CardItem
              key={repo.id}
              {...{ repo, now, onOpen, index, total: repos.length, top: row.start - offset }}
              {...placeOf(index, row.index, cells, pitch, itemWidth)}
              current={repo.id === currentId}
              tabbable={index === nav.focusIndex}
              hovered={repo.id === hover.hoverId}
              label={t('card.open', { name: repo.fullName })}
              onFocusItem={nav.focusItem}
              {...itemSelection(selection, repo.id)}
              {...{ renderCard: props.renderCard, renderActions: props.renderActions }}
            />
          );
        });
      })}
    </ul>
  );
}

export function RepoGrid(props: RepoGridProps): ReactElement {
  return props.mode === 'cards' ? <CardGrid {...props} /> : <CompactList {...props} />;
}
