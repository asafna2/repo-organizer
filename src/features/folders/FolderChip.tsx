// Main.dc.html: the folder of a repository on its card, like a shelf mark: the call number and the
// name of its first folder in the tree's order, and "+N" for the other folders that hold it. While
// any folder exists, a card without one says "No folder"; a compact row then shows nothing, and so
// does every card before the first folder is made.
import type { ReactElement } from 'react';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import { useFolderInfo } from './folder-context';

export interface FolderChipProps {
  readonly repo: RepoView;
  /** A compact row shows nothing for a repository in no folder. */
  readonly variant?: 'card' | 'row';
}

export function FolderChip({ repo, variant = 'card' }: FolderChipProps): ReactElement | null {
  const { t } = useT();
  const { tree, numbers } = useFolderInfo();
  if (tree.byId.size === 0) {
    return null;
  }
  const held = new Set(repo.folderIds);
  const firstId = [...numbers.keys()].find((id) => held.has(id));
  const first = firstId === undefined ? undefined : tree.byId.get(firstId);
  if (first === undefined) {
    return variant === 'row' ? null : (
      <span className="min-w-0 truncate text-ink2">{t('folders.chip.none')}</span>
    );
  }
  const more = held.size - 1;
  return (
    <span className="flex min-w-0 items-baseline gap-2 overflow-hidden whitespace-nowrap">
      <span className="flex-none font-mono text-[12.5px] font-bold">
        {numbers.get(first.folder.id)}
      </span>
      <span dir="auto" className="min-w-0 truncate font-medium">
        {first.folder.name}
      </span>
      {more > 0 ? (
        <span className="flex-none font-mono text-xs">
          {t('folders.chip.more', { count: more })}
        </span>
      ) : null}
    </span>
  );
}
