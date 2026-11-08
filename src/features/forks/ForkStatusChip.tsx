// Round 3, the user's item 17 (T11.06 brought forward): how an own fork stands against its
// upstream, on its index card and its compact row, beside the fork flag: "Up to date", "Behind by
// N commits", "Ahead by N commits" or "Diverged: N ahead, M behind" (fork-text.ts). Nothing shows
// until GitHub could compare the fork (fork-refresh.ts).
import { memo, type ReactElement } from 'react';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import { forkStatusText } from './fork-text';

const CHIP =
  'inline-flex h-5 min-w-0 flex-none items-center truncate border border-current px-1.5 ' +
  'text-[11.5px] font-bold';

export const ForkStatusChip = memo(function ForkStatusChip({
  repo,
}: {
  readonly repo: RepoView;
}): ReactElement | null {
  const { t } = useT();
  const status = repo.forkStatus;
  if (status?.state === undefined || status.state === null) {
    return null;
  }
  const { state, aheadBy, behindBy } = status;
  return <span className={CHIP}>{forkStatusText(t, { state, aheadBy, behindBy })}</span>;
});
