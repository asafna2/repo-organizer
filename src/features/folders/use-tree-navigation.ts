// T4.15: the keyboard of a folder tree (WAI-ARIA tree pattern), shared by the sidebar tree and the
// folder picker. One tree item is in the tab order (a roving tabindex): the one last focused, else
// the preferred one (the current folder), else the first. The keys come from tree-keys.ts, with
// the left and right arrows swapped right to left (the page's direction, as in use-grid-
// navigation). Items carry `data-tree-id`, which is how a move finds the element to focus.
import { useCallback, useState, type KeyboardEvent, type RefObject } from 'react';
import { useT } from '@/shared/i18n/use-t';
import type { FolderNode } from './folder-tree';
import { treeKeyAction } from './tree-keys';

export interface TreeNavigationOptions {
  /** The folders the tree shows, in display order. */
  readonly visible: readonly FolderNode[];
  readonly collapsed: ReadonlySet<string>;
  /** The item in the tab order before any other gets the focus (or null: the first). */
  readonly preferredId: string | null;
  readonly onExpandedChange: (id: string, expanded: boolean) => void;
  readonly onActivate: (id: string) => void;
  /** The tree element, where a move looks for the item to focus. */
  readonly listRef: RefObject<HTMLElement | null>;
}

export interface TreeNavigation {
  /** The item in the tab order, or null for an empty tree. */
  readonly tabbableId: string | null;
  readonly onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
  /** Records the item that received the focus. */
  readonly focusItem: (id: string) => void;
}

function itemOf(list: HTMLElement | null, id: string): HTMLElement | undefined {
  const items = list?.querySelectorAll<HTMLElement>('[data-tree-id]') ?? [];
  return [...items].find((item) => item.dataset.treeId === id);
}

function pickTabbable(
  visible: readonly FolderNode[],
  ids: readonly (string | null)[],
): string | null {
  const shown = new Set(visible.map((node) => node.folder.id));
  return ids.find((id) => id !== null && shown.has(id)) ?? visible[0]?.folder.id ?? null;
}

export function useTreeNavigation(options: TreeNavigationOptions): TreeNavigation {
  const { visible, collapsed, preferredId, onExpandedChange, onActivate, listRef } = options;
  const { dir } = useT();
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const tabbableId = pickTabbable(visible, [focusedId, preferredId]);

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLElement>) => {
      const id = event.target instanceof HTMLElement ? event.target.dataset.treeId : undefined;
      const action =
        id === undefined
          ? null
          : treeKeyAction(event.key, id, { visible, collapsed, rtl: dir === 'rtl' });
      if (action === null) {
        return;
      }
      event.preventDefault();
      if (action.kind === 'focus') {
        setFocusedId(action.id);
        itemOf(listRef.current, action.id)?.focus();
      } else if (action.kind === 'activate') {
        onActivate(action.id);
      } else {
        onExpandedChange(action.id, action.kind === 'expand');
      }
    },
    [visible, collapsed, dir, onActivate, onExpandedChange, listRef],
  );

  return { tabbableId, onKeyDown, focusItem: setFocusedId };
}
