// T4.07, FR-06, FR-18 (Main.dc.html): the folder route `#/folders/:id`. It is the library's main
// column for one folder: its repositories and those of its subfolders (D43; the screen passes
// the views of the folder filter), with search, filters and sort inside the folder. The head
// gives the kicker with the path from the top level (T4.16), the folder's name, the number of
// repositories shown, what the folder is and its actions (T4.16, T4.17). A folder that does not
// exist (deleted here or on another page) says so, with a way back; so does a folder that could
// not be read (Phase 3 UI review M4), instead of loading forever.
import type { ReactElement } from 'react';
import { useLibraryServices } from '@/features/dashboard-ui/library-services';
import { LibraryPane, type LibraryPaneProps } from '@/features/dashboard-ui/LibraryPane';
import { LinksSection } from '@/features/links/LinksSection';
import { useT } from '@/shared/i18n/use-t';
import { FolderActions } from './FolderActions';
import { FolderBreadcrumbs } from './FolderBreadcrumbs';
import { useFolderInfo } from './folder-context';
import { folderRoute } from './folder-routes';
import { folderPath, type FolderNode } from './folder-tree';
import { SECONDARY } from './folder-ui';

export interface FolderViewProps extends Omit<LibraryPaneProps, 'head'> {
  readonly folderId: string;
  /** Goes to another route of the dashboard. */
  readonly onNavigate: (route: string) => void;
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
}

export function FolderHead(props: FolderHeadProps): ReactElement {
  const { t } = useT();
  const { tree } = useFolderInfo();
  const { stores } = useLibraryServices();
  const { node, count, onNavigate } = props;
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
        <LinksSection folderId={node.folder.id} store={stores.links} />
      </div>
    </div>
  );
}

/** What the folder is: local, with how many subfolders, and its own description. */
function FolderAbout({ node }: { readonly node: FolderNode }): ReactElement {
  const { t } = useT();
  const kids = node.children.length;
  return (
    <>
      <p className="max-w-[64ch] text-base text-ink2">
        <span>{t('folders.sub.local')}</span>
        {kids === 0 ? null : <span className="ms-1">{t('folders.sub.kids', { count: kids })}</span>}
      </p>
      {node.folder.description === null ? null : (
        <p dir="auto" className="max-w-[64ch] text-base">
          {node.folder.description}
        </p>
      )}
    </>
  );
}

export function FolderView({ folderId, onNavigate, ...pane }: FolderViewProps): ReactElement {
  const { tree, ready, failed } = useFolderInfo();
  const node = tree.byId.get(folderId);
  if (node === undefined) {
    return (
      <MissingFolder
        absence={failed ? 'failed' : ready ? 'missing' : 'loading'}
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
    />
  );
  return <LibraryPane {...pane} head={head} viewKey={folderId} />;
}
