// Try-out 2026-11-12 (D58): the top of the popup on a repository page, "This repo": its name and
// whether the library has it. Not yet: "Save to library" saves it in one click, with no question
// about a destination, and its details open in the dashboard. Already there: "Edit" opens them.
// A failure says why; a missing or refused token comes with the way to the token settings. Code
// review M3: the background saves and opens the dashboard (use-quick-save.ts).
import { useId, type ReactElement } from 'react';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import { formatClockTime } from '@/shared/time/clock-time';
import { CheckIcon } from '@/shared/ui/icons';
import type { GitHubPageRepo } from './github-page-repo';
import type { QuickSaveFailure } from './quick-save';
import type { QuickSave } from './use-quick-save';

export interface RepoQuickSaveProps {
  readonly repo: GitHubPageRepo;
  /** Code review L3: the repository of a link right-clicked for the context menu, not the page. */
  readonly linked: boolean;
  /** The library's entry of the repository, or null when the library does not have it. */
  readonly entry: RepoView | null;
  readonly quick: QuickSave;
  readonly onEdit: (entry: RepoView) => void;
  readonly onTokenSettings: () => void;
}

const PRIMARY =
  'min-h-11 flex-none cursor-pointer border-2 border-inv bg-inv px-[18px] font-bold text-inv ' +
  'aria-disabled:cursor-wait';

function FailureLine(props: {
  readonly failure: QuickSaveFailure;
  readonly onTokenSettings: () => void;
}): ReactElement {
  const { t, locale } = useT();
  const { failure } = props;
  const time =
    failure.retryAt === undefined ? {} : { time: formatClockTime(failure.retryAt, locale) };
  return (
    <div className="flex flex-col items-start gap-1">
      <p role="alert" className="text-sm font-bold text-danger">
        {t(failure.messageKey, { ...failure.params, ...time })}
      </p>
      {failure.kind === 'token' ? (
        <button
          type="button"
          onClick={props.onTokenSettings}
          className="min-h-11 cursor-pointer text-[13.5px] font-bold underline underline-offset-[3px]"
        >
          {t('popup.repo.tokenSettings')}
        </button>
      ) : null}
    </div>
  );
}

function SaveRow({ quick }: { readonly quick: QuickSave }): ReactElement {
  const { t } = useT();
  const { kind } = quick.state;
  const waiting = kind === 'busy' || kind === 'saved';
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      {/* Code review L7: a live region from the start, so "Saved. Opening…" is announced. */}
      <span role="status" className="flex-auto text-[13px] text-ink2">
        {t(kind === 'saved' ? 'popup.repo.opening' : 'popup.repo.notInLibrary')}
      </span>
      <button
        type="button"
        aria-disabled={waiting}
        onClick={waiting ? undefined : quick.save}
        className={PRIMARY}
      >
        {t(kind === 'busy' ? 'popup.repo.saving' : 'popup.repo.save')}
      </button>
    </div>
  );
}

function EditRow(props: { readonly entry: RepoView; readonly onEdit: (e: RepoView) => void }) {
  const { t } = useT();
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <span className="flex flex-auto items-center gap-1.5 font-bold">
        <CheckIcon className="size-[17px] flex-none" />
        <span>{t('popup.repo.inLibrary')}</span>
      </span>
      <button
        type="button"
        onClick={() => {
          props.onEdit(props.entry);
        }}
        className={PRIMARY}
      >
        {t('popup.repo.edit')}
      </button>
    </div>
  );
}

export function RepoQuickSave(props: RepoQuickSaveProps): ReactElement {
  const { t } = useT();
  const heading = useId();
  const { repo, entry, quick } = props;
  const owner = repo.fullName.slice(0, repo.fullName.length - repo.name.length);
  return (
    <section aria-labelledby={heading} className="flex flex-col gap-2.5 border-2 border-frame p-3">
      <h2 id={heading} className="text-[12.5px] font-extrabold tracking-[0.08em]">
        {t(props.linked ? 'popup.repo.titleLinked' : 'popup.repo.title')}
      </h2>
      <bdi dir="ltr" className="block font-mono [overflow-wrap:anywhere] rtl:text-end">
        <span className="text-[13px] text-ink2">{owner}</span>
        <span className="text-[16px] font-bold">{repo.name}</span>
      </bdi>
      {entry === null ? <SaveRow quick={quick} /> : <EditRow entry={entry} onEdit={props.onEdit} />}
      {quick.state.kind === 'failed' ? (
        <FailureLine failure={quick.state.failure} onTokenSettings={props.onTokenSettings} />
      ) : null}
    </section>
  );
}
