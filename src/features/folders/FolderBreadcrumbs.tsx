// T4.16, FR-18 (Main.dc.html): the path of a subfolder in its head, from the top level down to it.
// Each folder above it is a button that opens that folder; the folder itself is the current page.
// A top-level folder has no path to show. Names keep their own direction; the separators turn
// with the page's direction.
import type { ReactElement } from 'react';
import type { Folder } from '@/shared/db/types';
import { useT } from '@/shared/i18n/use-t';
import { ChevronIcon } from '@/shared/ui/icons';

export interface FolderBreadcrumbsProps {
  /** The folders from the top level down to the current one (folderPath). */
  readonly path: readonly Folder[];
  readonly onOpen: (id: string) => void;
}

export function FolderBreadcrumbs({ path, onOpen }: FolderBreadcrumbsProps): ReactElement | null {
  const { t } = useT();
  if (path.length < 2) {
    return null;
  }
  const last = path.length - 1;
  return (
    <nav aria-label={t('folders.crumbs')}>
      <ol className="flex flex-wrap items-center gap-x-0.5">
        {path.map((folder, index) => (
          <li key={folder.id} className="flex items-center">
            {index === 0 ? null : (
              <ChevronIcon className="size-3.5 text-ink3 ltr:-rotate-90 rtl:rotate-90" />
            )}
            {index === last ? (
              <span aria-current="page" dir="auto" className="px-1.5 text-[13.5px] font-bold">
                {folder.name}
              </span>
            ) : (
              <button
                type="button"
                dir="auto"
                onClick={() => {
                  onOpen(folder.id);
                }}
                className="inline-flex min-h-11 cursor-pointer items-center px-1.5 text-[13.5px] font-bold underline underline-offset-3"
              >
                {folder.name}
              </button>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
