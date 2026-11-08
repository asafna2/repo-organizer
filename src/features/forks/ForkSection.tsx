// Round 3, the user's item 17 (T11.06 brought forward): the upstream of an own fork in its details
// pane: which repository it was forked from, how it stands ("Behind by 3 commits"), when GitHub
// was last asked (at most daily, with the full sync), and "Check now" for this fork. Before the
// first check it says so; a check GitHub could not compare (no parent, a missing branch, no
// common history) says that. A repository that is not an own fork shows nothing.
import { useId, type ReactElement } from 'react';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import { formatRelativeTime } from '@/shared/time/relative-time';
import { CheckForksButton } from './CheckForksButton';
import { forkStatusText } from './fork-text';

const SECTION = 'flex flex-col gap-1.5 border-t border-line pt-5';
const BUTTON =
  'inline-flex min-h-11 cursor-pointer items-center self-start border-2 border-frame bg-bg px-4 ' +
  'font-bold text-ink disabled:cursor-default disabled:opacity-60';

function StatusLines({ repo, now }: { readonly repo: RepoView; readonly now: number }) {
  const { t, locale } = useT();
  const status = repo.forkStatus;
  if (status === null) {
    return <p className="font-bold">{t('fork.never')}</p>;
  }
  const { state, aheadBy, behindBy } = status;
  const when = formatRelativeTime(status.checkedAt, now, locale) ?? '';
  return (
    <>
      {status.parentFullName === null ? null : (
        <p className="text-sm">{t('fork.of', { parent: status.parentFullName })}</p>
      )}
      <p className="font-bold">
        {state === null ? t('fork.uncompared') : forkStatusText(t, { state, aheadBy, behindBy })}
      </p>
      <p className="text-sm text-ink2">{t('fork.checked', { time: when })}</p>
    </>
  );
}

export function ForkSection(props: {
  readonly repo: RepoView;
  readonly now: number;
}): ReactElement | null {
  const { t } = useT();
  const heading = useId();
  const { repo } = props;
  if (!repo.isFork || !repo.sources.owned) {
    return null;
  }
  return (
    <section aria-labelledby={heading} className={SECTION}>
      <h3 id={heading} className="font-display text-[19px] font-normal">
        {t('fork.title')}
      </h3>
      <StatusLines repo={repo} now={props.now} />
      <CheckForksButton repoId={repo.id} labelKey="fork.checkNow" className={BUTTON} />
    </section>
  );
}
