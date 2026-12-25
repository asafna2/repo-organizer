// T4.07, FR-06, FR-18 (Main.dc.html): the folder route `#/folders/:id`. It is the library's main
// column for one folder: its repositories and those of its subfolders (D43; the screen passes
// the views of the folder filter), with search, filters and sort inside the folder. The head
// gives the kicker with the path from the top level (T4.16), the folder's name, the number of
// repositories shown, what the folder is and its actions (T4.16, T4.17). A folder that does not
// exist (deleted here or on another page) says so, with a way back; so does a folder that could
// not be read (Phase 3 UI review M4), instead of loading forever. Phase 4 review L2: a folder that
// is live in the store but not in the tree yet (made a moment ago, before the next read) waits
// instead of being called gone; and when the view moves from one folder to another (a new
// subfolder, a breadcrumb, the parent after a deletion) while the focus was lost with the old
// head, the new heading takes it.
import { useEffect, useRef, useState, type ReactElement } from 'react';
import { useLibraryServices } from '@/features/dashboard-ui/library-services';
import { LibraryPane, type LibraryPaneProps } from '@/features/dashboard-ui/LibraryPane';
import { LinksSection } from '@/features/links/LinksSection';
import { useT } from '@/shared/i18n/use-t';
import { FolderActions } from './FolderActions';
import { FolderBreadcrumbs } from './FolderBreadcrumbs';
import { useFolderInfo } from './folder-context';
import { FolderNote } from './FolderNote';
import { folderRoute } from './folder-routes';
import { folderPath, type FolderNode, type FolderTree } from './folder-tree';
import { SECONDARY } from './folder-ui';

export interface FolderViewProps extends Omit<LibraryPaneProps, 'head'> {
  readonly folderId: string;
  /** Goes to another route of the dashboard. */
  readonly onNavigate: (route: string) => void;
  /** D64: draws the folder's column (the new look's); today's LibraryPane when left out. */
  readonly renderPane?: (pane: LibraryPaneProps) => ReactElement;
}

function libraryPaneOf(pane: LibraryPaneProps): ReactElement {
  return <LibraryPane {...pane} />;
}

const COLUMN =
  'flex min-w-0 flex-[999_1_520px] flex-col gap-[22px] px-[clamp(16px,3vw,32px)] pt-7 pb-12';

/** Why the folder of the route is not in the tree: not read yet, not readable, or gone. */
type Absence = 'loading' | 'failed' | 'missing';

function MissingFolder(props: { readonly absence: Absence; readonly onBack: () => void }) {
  const { t } = useT();
  if (props.absence === 'loading') {
    return (
      <section className={COLUMN}>
        <p role="status" className="text-ink2">
          {t('folders.loading')}
        </p>
      </section>
    );
  }
  const back = (
    <button type="button" onClick={props.onBack} className={SECONDARY}>
      {t('folders.missing.back')}
    </button>
  );
  if (props.absence === 'failed') {
    return (
      <section className={COLUMN}>
        <div className="flex flex-col items-start gap-3 border-2 border-frame p-4">
          <p role="alert" className="font-bold text-danger">
            {t('errors.userData.read')}
          </p>
          {back}
        </div>
      </section>
    );
  }
  return (
    <section className={COLUMN}>
      <div className="flex flex-col items-start gap-3 border-2 border-dashed border-frame px-5 py-14">
        <h1 className="font-display text-[26px]">{t('folders.missing.title')}</h1>
        <p className="text-ink2">{t('folders.missing.body')}</p>
        {back}
      </div>
    </section>
  );
}

interface FolderHeadProps {
  readonly node: FolderNode;
  readonly count: number;
  readonly onNavigate: (route: string) => void;
  /** The view came here from another folder: take the focus if the old head took it along. */
  readonly arrived?: boolean;
}

/** Whether the focus went with an element that left the page (it fell to the body). */
function focusLost(): boolean {
  const active = document.activeElement;
  return active === null || active === document.body || !active.isConnected;
}

export function FolderHead(props: FolderHeadProps): ReactElement {
  const { t } = useT();
  const { tree } = useFolderInfo();
  const { stores } = useLibraryServices();
  const { node, count, onNavigate, arrived = false } = props;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (arrived && focusLost()) {
      heading.current?.focus();
    }
  }, [arrived]);
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex min-h-[22px] flex-wrap items-center gap-x-1.5">
        <span className="text-[13px] font-extrabold tracking-[0.08em] uppercase">
          {t('folders.kicker')}
        </span>
        <FolderBreadcrumbs
          path={folderPath(tree, node.folder.id)}
          onOpen={(id) => {
            onNavigate(folderRoute(id));
          }}
        />
      </div>
      <div className="flex flex-wrap items-end gap-x-[18px] gap-y-1.5">
        <h1
          ref={heading}
          tabIndex={-1}
          dir="auto"
          className="font-display text-[clamp(40px,5vw,56px)] leading-[1.05] tracking-[-0.01em] [overflow-wrap:anywhere]"
        >
          {node.folder.name}
        </h1>
        <span className="bg-inv px-2.5 font-mono text-[clamp(32px,4vw,46px)] leading-[1.1] font-bold text-inv">
          <span aria-hidden="true">{count}</span>
          <span className="sr-only">{t('repos.count', { count })}</span>
        </span>
      </div>
      <FolderAbout node={node} />
      <FolderActions node={node} onNavigate={onNavigate} />
      <div className="max-w-[640px] border-t border-line pt-4">
        <FolderNote folderId={node.folder.id} />
      </div>
      <div className="max-w-[640px] border-t border-line pt-4">
        <LinksSection folderId={node.folder.id} store={stores.links} />
      </div>
    </div>
  );
}

/** What the folder is: local, with how many subfolders. Its description is its note (FolderNote). */
function FolderAbout({ node }: { readonly node: FolderNode }): ReactElement {
  const { t } = useT();
  const kids = node.children.length;
  return (
    <p className="max-w-[64ch] text-base text-ink2">
      <span>{t('folders.sub.local')}</span>
      {kids === 0 ? null : <span className="ms-1">{t('folders.sub.kids', { count: kids })}</span>}
    </p>
  );
}

/** Whether the view came to the folder shown from another folder (not on its first one). */
function useArrival(id: string | null): boolean {
  const [visit, setVisit] = useState<{ readonly id: string; readonly moved: boolean } | null>(null);
  if (id !== null && visit?.id !== id) {
    setVisit({ id, moved: visit !== null });
  }
  return visit !== null && visit.id === id && visit.moved;
}

/**
 * Whether a folder that is not in the tree is live in the store (null while it is looked up),
 * asked again whenever the tree changes.
 */
function useStoredLive(folderId: string, inTree: boolean, tree: FolderTree): boolean | null {
  const { stores } = useLibraryServices();
  const [found, setFound] = useState<{ readonly id: string; readonly live: boolean } | null>(null);
  useEffect(() => {
    if (inTree) {
      return undefined;
    }
    let current = true;
    const settle = (live: boolean): void => {
      if (current) {
        setFound({ id: folderId, live });
      }
    };
    stores.folders.findById(folderId).then(
      (folder) => {
        settle(folder !== null);
      },
      () => {
        settle(false);
      },
    );
    return () => {
      current = false;
    };
  }, [folderId, inTree, tree, stores.folders]);
  return found?.id === folderId ? found.live : null;
}

function absenceOf(
  info: { readonly ready: boolean; readonly failed: boolean },
  live: boolean | null,
): Absence {
  if (info.failed) {
    return 'failed';
  }
  return info.ready && live === false ? 'missing' : 'loading';
}

export function FolderView({
  folderId,
  onNavigate,
  renderPane = libraryPaneOf,
  ...pane
}: FolderViewProps): ReactElement {
  const info = useFolderInfo();
  const { tree } = info;
  const node = tree.byId.get(folderId);
  const arrived = useArrival(node === undefined ? null : folderId);
  const live = useStoredLive(folderId, node !== undefined, tree);
  if (node === undefined) {
    return (
      <MissingFolder
        absence={absenceOf(info, live)}
        onBack={() => {
          onNavigate('/');
        }}
      />
    );
  }
  // Keyed by folder: an open form or dialog never carries over to another folder.
  const head = (
    <FolderHead
      key={node.folder.id}
      node={node}
      count={pane.shown.length}
      onNavigate={onNavigate}
      arrived={arrived}
    />
  );
  return renderPane({ ...pane, head, viewKey: folderId });
}
