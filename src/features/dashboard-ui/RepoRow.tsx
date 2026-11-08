// T2.15, D52: one repository as one line of the compact list: the name and flags with the
// description beside them, then the language, the stars and the date. On narrow screens only the
// name column and the date stay.
import { memo, type ReactElement } from 'react';
import { FolderChip } from '@/features/folders/FolderChip';
import { DueChip } from '@/features/follow-ups/DueChip';
import { ForkStatusChip } from '@/features/forks/ForkStatusChip';
import { LinkCountChip } from '@/features/links/LinkCountChip';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import { RepoFlags, SourceIcons, StarCount, dateLine, ownerPrefix } from './repo-parts';

export interface RepoRowProps {
  readonly repo: RepoView;
  readonly now: number;
}

/** The columns of the compact list; CompactList uses them for its header too. */
export const ROW_COLUMNS =
  'grid w-full grid-cols-[minmax(0,1fr)_9rem] items-center gap-x-4 md:grid-cols-[minmax(0,1fr)_8rem_5.5rem_10rem]';

export const RepoRow = memo(function RepoRow({ repo, now }: RepoRowProps): ReactElement {
  const { t, locale } = useT();
  return (
    <span className={`${ROW_COLUMNS} text-start text-sm`}>
      <span className="flex min-w-0 items-center gap-2">
        <SourceIcons repo={repo} className="size-[15px]" />
        <bdi dir="ltr" className="min-w-0 shrink-0 truncate font-mono text-[13.5px]">
          <span className="text-ink2">{ownerPrefix(repo)}</span>
          <span className="font-bold">{repo.name}</span>
        </bdi>
        <RepoFlags repo={repo} />
        <ForkStatusChip repo={repo} />
        <LinkCountChip count={repo.linkCount} compact />
        <DueChip repo={repo} now={now} compact />
        <span className="hidden max-w-[9rem] min-w-0 flex-none text-[13px] lg:flex">
          <FolderChip repo={repo} variant="row" />
        </span>
        {repo.description === null ? null : (
          <span dir="auto" className="min-w-0 flex-1 truncate text-ink2">
            {repo.description}
          </span>
        )}
      </span>
      <span className="hidden truncate md:block">{repo.language ?? t('common.none')}</span>
      <span className="hidden md:block">
        <StarCount count={repo.stargazersCount} />
      </span>
      <span className="truncate text-ink2">{dateLine(repo, now, t, locale) ?? ''}</span>
    </span>
  );
});
