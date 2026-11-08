// T4.15, FR-06, FR-18 (Main.dc.html, "Folders" in the details pane): the folders of the open
// repository, as the folder tree picker. Checking a folder puts the repository in it, unchecking
// takes it out (a tombstone, PRD 3.7); a repository can be in any number of folders, at any
// level. The checked folders are its live memberships, so a change anywhere shows at once. A
// failed write is an alert.
import { useId, useState, type ReactElement } from 'react';
import { useLibraryServices } from '@/features/dashboard-ui/library-services';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import { useFolderInfo } from './folder-context';
import { folderErrorText } from './folder-messages';
import { FolderTreePicker, NoFolders } from './FolderTreePicker';

export interface RepoFoldersSectionProps {
  readonly repo: RepoView;
}

export function RepoFoldersSection({ repo }: RepoFoldersSectionProps): ReactElement {
  const { t } = useT();
  const headingId = useId();
  const { tree } = useFolderInfo();
  const { stores } = useLibraryServices();
  const [error, setError] = useState<string | null>(null);
  const toggle = (folderId: string, checked: boolean): void => {
    const write = checked
      ? stores.folderItems.add(folderId, repo.id)
      : stores.folderItems.remove(folderId, repo.id);
    void write.then((result) => {
      setError(result.success ? null : folderErrorText(result.error, t));
    });
  };
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2.5">
      <h3 id={headingId} className="font-display text-[19px] font-normal">
        {t('details.folders')}
      </h3>
      {tree.roots.length === 0 ? (
        <NoFolders />
      ) : (
        <FolderTreePicker
          label={t('folders.picker.label', { name: repo.fullName })}
          checked={repo.folderIds}
          onToggle={toggle}
        />
      )}
      {error === null ? null : (
        <p role="alert" className="text-[13.5px] font-bold text-danger">
          {error}
        </p>
      )}
    </section>
  );
}
