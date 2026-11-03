// T4.15, FR-18: the folder picker of the details pane and the triage queue (and of the bulk
// actions in P6 and the save popup in P7): the folder tree as a multi-select WAI-ARIA tree. A
// folder is checked (aria-checked) when the repository is in it; Space, Enter or a click puts the
// repository in it or takes it out. With `single` (the bulk bar) one folder is chosen at a time:
// the tree is single-select and the chosen folder is selected (aria-selected). The keys are the sidebar tree's (use-tree-navigation.ts);
// folders open and close here without touching the sidebar's stored state.
import { useMemo, useRef, useState, type ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { CheckIcon, ChevronIcon } from '@/shared/ui/icons';
import { useFolderInfo } from './folder-context';
import { siblingsOf, visibleNodes } from './folder-outline';
import type { FolderNode } from './folder-tree';
import { useTreeNavigation } from './use-tree-navigation';

export interface FolderTreePickerProps {
  /** The accessible name of the tree. */
  readonly label: string;
  /** The folders the repository is in. */
  readonly checked: readonly string[];
  readonly onToggle: (id: string, checked: boolean) => void;
  /** One folder at a time: a single-select tree. */
  readonly single?: boolean;
}

interface PickerRowProps {
  readonly node: FolderNode;
  readonly checked: boolean;
  readonly expanded: boolean;
  readonly tabbable: boolean;
  readonly onToggle: (id: string, checked: boolean) => void;
  readonly onExpandedChange: (id: string, expanded: boolean) => void;
  readonly onFocusItem: (id: string) => void;
  readonly single: boolean;
}

function PickerRow(props: PickerRowProps): ReactElement {
  const { tree, numbers } = useFolderInfo();
  const { node, checked, expanded } = props;
  const { id, name } = node.folder;
  const siblings = siblingsOf(tree, node);
  const hasChildren = node.children.length > 0;
  return (
    <li
      role="treeitem"
      data-tree-id={id}
      aria-level={node.depth}
      aria-setsize={siblings.length}
      aria-posinset={siblings.indexOf(node) + 1}
      aria-expanded={hasChildren ? expanded : undefined}
      aria-checked={props.single ? undefined : checked}
      aria-selected={props.single ? checked : undefined}
      tabIndex={props.tabbable ? 0 : -1}
      onClick={() => {
        props.onToggle(id, !checked);
      }}
      onFocus={() => {
        props.onFocusItem(id);
      }}
      className="flex min-h-11 cursor-pointer items-stretch border-b border-line last:border-b-0"
    >
      <span
        className="flex min-w-0 flex-auto items-center gap-2.5 pe-3"
        style={{ paddingInlineStart: 12 + (node.depth - 1) * 18 }}
      >
        <span className="flex size-[18px] flex-none items-center justify-center border-2 border-frame">
          {checked ? <CheckIcon className="size-3.5" /> : null}
        </span>
        <span className="font-mono text-xs text-ink3">{numbers.get(id)}</span>
        <span dir="auto" className="min-w-0 truncate">
          {name}
        </span>
      </span>
      {hasChildren ? <PickerToggle {...props} /> : null}
    </li>
  );
}

function PickerToggle({ node, expanded, onExpandedChange }: PickerRowProps): ReactElement {
  return (
    <span
      aria-hidden="true"
      onClick={(event) => {
        event.stopPropagation();
        onExpandedChange(node.folder.id, !expanded);
      }}
      className="flex w-11 flex-none items-center justify-center border-s border-line"
    >
      <ChevronIcon className={`size-[15px] ${expanded ? '' : 'ltr:-rotate-90 rtl:rotate-90'}`} />
    </span>
  );
}

/** Which folders are closed in this picker; all are open at first. */
function useLocalCollapsed() {
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const setExpanded = (id: string, expanded: boolean): void => {
    setCollapsed((current) =>
      expanded ? new Set([...current].filter((each) => each !== id)) : new Set([...current, id]),
    );
  };
  return { collapsed, setExpanded };
}

export function FolderTreePicker(props: FolderTreePickerProps): ReactElement {
  const { tree } = useFolderInfo();
  const { collapsed, setExpanded } = useLocalCollapsed();
  const visible = useMemo(() => visibleNodes(tree, collapsed), [tree, collapsed]);
  const checked = new Set(props.checked);
  const listRef = useRef<HTMLUListElement>(null);
  const { onToggle } = props;
  const nav = useTreeNavigation({
    ...{ visible, collapsed, listRef, preferredId: null, onExpandedChange: setExpanded },
    onActivate: (id) => {
      onToggle(id, !checked.has(id));
    },
  });
  return (
    <ul
      ref={listRef}
      role="tree"
      aria-label={props.label}
      aria-multiselectable={props.single === true ? undefined : true}
      onKeyDown={nav.onKeyDown}
      className="flex flex-col border-[1.5px] border-frame"
    >
      {visible.map((node) => (
        <PickerRow
          key={node.folder.id}
          node={node}
          checked={checked.has(node.folder.id)}
          expanded={!collapsed.has(node.folder.id)}
          tabbable={node.folder.id === nav.tabbableId}
          onToggle={onToggle}
          onExpandedChange={setExpanded}
          onFocusItem={nav.focusItem}
          single={props.single === true}
        />
      ))}
    </ul>
  );
}

/** The folder picker's text for "no folders yet". */
export function NoFolders(): ReactElement {
  const { t } = useT();
  return <p className="text-sm text-ink2">{t('folders.picker.none')}</p>;
}
