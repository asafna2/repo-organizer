// T4.15, FR-18 (Main.dc.html): the folder tree of the sidebar, as a WAI-ARIA tree. Each row is a
// tree item with its level, its place among its siblings and, when it has subfolders, whether it
// is open (aria-expanded). The row shows the folder's call number, its name and its count with
// the subfolders included (D43, T4.18); the current folder is inverted and its count takes the
// highlight as the active state (D50). The keyboard is use-tree-navigation.ts; the chevron at the
// row's end opens and closes it for a pointer, so it is not a separate stop in the tab order.
import { useMemo, useRef, type ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { ChevronIcon } from '@/shared/ui/icons';
import { siblingsOf, visibleNodes } from './folder-outline';
import type { FolderNode, FolderTree as Tree } from './folder-tree';
import { useTreeNavigation } from './use-tree-navigation';

export interface FolderTreeProps {
  readonly tree: Tree;
  /** Repositories per folder, its subfolders included (D43). */
  readonly counts: ReadonlyMap<string, number>;
  /** The call number of each folder ("1.2"). */
  readonly numbers: ReadonlyMap<string, string>;
  /** The folder open in the main column, or null. */
  readonly currentId: string | null;
  readonly collapsed: ReadonlySet<string>;
  readonly onExpandedChange: (id: string, expanded: boolean) => void;
  readonly onOpen: (id: string) => void;
}

/** Indent per level beyond the first, after the 20px of the sidebar's rows (Main.dc.html). */
const INDENT_PX = 18;

interface RowProps {
  readonly node: FolderNode;
  readonly tree: Tree;
  readonly count: number;
  readonly number: string;
  readonly current: boolean;
  readonly expanded: boolean;
  readonly tabbable: boolean;
  readonly onToggle: (id: string, expanded: boolean) => void;
  readonly onOpen: (id: string) => void;
  readonly onFocusItem: (id: string) => void;
}

function Toggle(props: Pick<RowProps, 'node' | 'expanded' | 'onToggle'>): ReactElement {
  const { node, expanded } = props;
  const turn = expanded ? '' : 'ltr:-rotate-90 rtl:rotate-90';
  return (
    <span
      aria-hidden="true"
      data-tree-toggle={node.folder.id}
      onClick={(event) => {
        event.stopPropagation();
        props.onToggle(node.folder.id, !expanded);
      }}
      className="flex w-11 flex-none items-center justify-center border-s border-line"
    >
      <ChevronIcon className={`size-[15px] ${turn}`} />
    </span>
  );
}

function TreeRow(props: RowProps): ReactElement {
  const { t } = useT();
  const { node, current, expanded, count } = props;
  const { id, name } = node.folder;
  const siblings = siblingsOf(props.tree, node);
  const hasChildren = node.children.length > 0;
  return (
    <li
      role="treeitem"
      data-tree-id={id}
      aria-level={node.depth}
      aria-setsize={siblings.length}
      aria-posinset={siblings.indexOf(node) + 1}
      aria-expanded={hasChildren ? expanded : undefined}
      aria-selected={current}
      data-state={current ? 'active' : undefined}
      tabIndex={props.tabbable ? 0 : -1}
      onClick={() => {
        props.onOpen(id);
      }}
      onFocus={() => {
        props.onFocusItem(id);
      }}
      className="group flex min-h-11 cursor-pointer items-stretch border-t border-line font-medium text-ink aria-selected:bg-inv aria-selected:font-bold aria-selected:text-inv"
    >
      <span
        className="flex min-w-0 flex-auto items-center gap-2.5 pe-3"
        style={{ paddingInlineStart: 20 + (node.depth - 1) * INDENT_PX }}
      >
        <span className="min-w-7 flex-none font-mono text-xs text-ink3 group-aria-selected:text-inv">
          {props.number}
        </span>
        <span className="min-w-0 flex-auto truncate">{name}</span>
        <span data-hl="active" className="px-1.5 font-mono text-[13px]">
          <span aria-hidden="true">{count}</span>
          <span className="sr-only">{t('folders.count', { count })}</span>
        </span>
      </span>
      {hasChildren ? (
        <Toggle node={node} expanded={expanded} onToggle={props.onToggle} />
      ) : (
        <span aria-hidden="true" className="w-11 flex-none border-s border-line" />
      )}
    </li>
  );
}

export function FolderTree(props: FolderTreeProps): ReactElement {
  const { t } = useT();
  const { tree, collapsed } = props;
  const visible = useMemo(() => visibleNodes(tree, collapsed), [tree, collapsed]);
  const listRef = useRef<HTMLUListElement>(null);
  const nav = useTreeNavigation({
    listRef,
    visible,
    collapsed,
    preferredId: props.currentId,
    onExpandedChange: props.onExpandedChange,
    onActivate: props.onOpen,
  });
  return (
    <ul
      ref={listRef}
      role="tree"
      aria-label={t('folders.tree')}
      onKeyDown={nav.onKeyDown}
      className="flex flex-col"
    >
      {visible.map((node) => (
        <TreeRow
          key={node.folder.id}
          {...{ node, tree }}
          count={props.counts.get(node.folder.id) ?? 0}
          number={props.numbers.get(node.folder.id) ?? ''}
          current={node.folder.id === props.currentId}
          expanded={!collapsed.has(node.folder.id)}
          tabbable={node.folder.id === nav.tabbableId}
          onToggle={props.onExpandedChange}
          onOpen={props.onOpen}
          onFocusItem={nav.focusItem}
        />
      ))}
    </ul>
  );
}
