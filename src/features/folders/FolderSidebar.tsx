// T4.07 (Main.dc.html): the parts of the sidebar below the library views. "Views" holds the
// unsorted queue with its count from every source (FR-07); "Folders" holds the folder tree with
// the count of each folder, its subfolders included (D43, T4.18), and a form for a new top-level
// folder. Removed repositories are never counted. The owners section (FR-20) follows them. The
// unsorted count waits for the first read of the user data (before it, every repository looks
// unsorted) and is left out after a failed read (Phase 4 review L3). Phase 5 adds the follow-up
// view's entry to "Views" (T5.07).
import { useId, useMemo, type ReactElement, type ReactNode } from 'react';
import { OwnersSection } from '@/features/owners/OwnersSection';
import { folderCounts, type RepoFilters } from '@/features/search/filters';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import { FolderIcon } from '@/shared/ui/icons';
import { useFolderInfo } from './folder-context';
import { SIDEBAR_BUTTON, SIDEBAR_HEADING } from './folder-ui';
import { FolderTree } from './FolderTree';
import { ListsImportAction } from './ListsImportAction';
import { NewFolderForm } from './NewFolderForm';
import { countUnsorted } from './unsorted';
import { useCollapsedFolders } from './use-collapsed-folders';

export interface FolderSidebarProps {
  /** Every repository as a view, or null while loading. */
  readonly views: readonly RepoView[] | null;
  /** The folder open in the main column, or null. */
  readonly currentFolderId: string | null;
  /** The library's filters: the unsorted view and the owner are filters. */
  readonly filters: RepoFilters;
  readonly onOpenFolder: (id: string) => void;
  readonly onShowUnsorted: () => void;
  readonly onSelectOwner: (login: string) => void;
  /** Phase 5: the follow-up view's entry, after the unsorted one in "Views" (T5.07). */
  readonly dueEntry?: ReactNode;
}

function ViewsSection(props: {
  /** Null while it is not known. */
  readonly count: number | null;
  readonly pressed: boolean;
  readonly onShow: () => void;
  readonly children?: ReactNode;
}): ReactElement {
  const { t } = useT();
  return (
    <nav aria-label={t('folders.views')} className="flex flex-col border-b border-line">
      <span className={SIDEBAR_HEADING}>{t('folders.views')}</span>
      <button
        type="button"
        aria-pressed={props.pressed}
        data-state={props.pressed ? 'active' : undefined}
        onClick={props.onShow}
        className={SIDEBAR_BUTTON}
      >
        <span className="flex-auto">{t('nav.unsorted')}</span>
        {props.count === null ? null : (
          <span
            data-hl="active"
            className="px-1.5 font-mono text-[13px] font-bold underline underline-offset-3"
          >
            {props.count}
          </span>
        )}
      </button>
      {props.children}
    </nav>
  );
}

function FoldersSection(props: {
  readonly counts: ReadonlyMap<string, number>;
  readonly currentId: string | null;
  readonly onOpen: (id: string) => void;
}): ReactElement {
  const { t } = useT();
  const headingId = useId();
  const { tree, numbers } = useFolderInfo();
  const { collapsed, setExpanded } = useCollapsedFolders();
  return (
    <section aria-labelledby={headingId} className="flex flex-col border-b border-line">
      <h2 id={headingId} className={`${SIDEBAR_HEADING} flex items-center gap-2`}>
        <FolderIcon className="size-4" />
        <span>{t('folders.tree')}</span>
      </h2>
      {tree.roots.length === 0 ? (
        <p className="px-5 pb-3 text-sm text-ink2">{t('folders.none')}</p>
      ) : (
        <FolderTree
          {...{ tree, numbers, collapsed }}
          counts={props.counts}
          currentId={props.currentId}
          onExpandedChange={setExpanded}
          onOpen={props.onOpen}
        />
      )}
      <div className="flex flex-col gap-2 border-t border-line px-5 py-3">
        <NewFolderForm parentId={null} label={t('folders.new')} />
        <ListsImportAction />
      </div>
    </section>
  );
}

export function FolderSidebar(props: FolderSidebarProps): ReactElement {
  const { views, filters, currentFolderId } = props;
  const { ready, failed } = useFolderInfo();
  const active = useMemo(() => (views ?? []).filter((view) => view.status !== 'gone'), [views]);
  const counts = useMemo(() => folderCounts(active), [active]);
  const unsorted = useMemo(() => countUnsorted(active), [active]);
  return (
    <div className="flex flex-col">
      <ViewsSection
        count={ready && !failed ? unsorted : null}
        pressed={filters.unsorted && currentFolderId === null}
        onShow={props.onShowUnsorted}
      >
        {props.dueEntry}
      </ViewsSection>
      <FoldersSection counts={counts} currentId={currentFolderId} onOpen={props.onOpenFolder} />
      <OwnersSection
        views={views}
        current={currentFolderId === null ? filters.owner : null}
        onSelect={props.onSelectOwner}
      />
    </div>
  );
}
