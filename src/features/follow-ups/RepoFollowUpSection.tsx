// T5.07 (Main.dc.html, "Follow-up" in the details pane): the follow-up of the open repository,
// after its folders. An open follow-up shows how it reads (overdue on the danger fill, due today
// in the due-today state, D50) and its reason, with Done, Snooze (the quick picks) and Remove;
// without one, the question of when to come back. The picker sets or changes the date, and the
// notice says whether a due follow-up can notify. Every written edit refreshes the reminders
// (follow-up-actions.ts) and is announced in a status region that stays on the page; a refused
// one is an alert. Done and Remove take the open follow-up and its buttons away once the change is
// read back, so they move the focus to the section's heading first, as DueView does (review M2).
// Keyed by the repository, so nothing leaks into the next one.
import { useId, useRef, useState, type ReactElement, type RefObject } from 'react';
import type { RepoView } from '@/features/search/repo-view';
import type { FollowUp } from '@/shared/db/types';
import { useT } from '@/shared/i18n/use-t';
import type { Result } from '@/shared/result';
import { CheckIcon } from '@/shared/ui/icons';
import { dueStateAttributes } from './DueChip';
import { describeDue, type DueState } from './due-label';
import { useFollowUpActions } from './follow-up-actions';
import { useFollowUpServices } from './follow-up-services';
import type { FollowUpError } from './follow-up-store';
import { FollowUpPicker, PICK_BUTTON } from './FollowUpPicker';
import { ReminderNotice } from './ReminderNotice';
import { SnoozeMenu } from './SnoozeMenu';

export interface RepoFollowUpSectionProps {
  readonly repo: RepoView;
  readonly now: number;
}

const BLOCK_TONES: Readonly<Record<DueState, string>> = {
  overdue: 'bg-danger text-on-danger',
  today: '',
  upcoming: 'bg-soft text-ink',
};

/** How a fire time reads now, in the page's zone and language. */
function useDescribe(now: number): (fireAt: number) => ReturnType<typeof describeDue> {
  const { t, locale } = useT();
  const { timeZone } = useFollowUpServices();
  return (fireAt) => describeDue(fireAt, { now, timeZone, t, locale });
}

/** The edits of the section, each announced once written or shown as an alert. */
function useSectionActions(
  repoId: number,
  now: number,
  heading: RefObject<HTMLHeadingElement | null>,
) {
  const { t } = useT();
  const actions = useFollowUpActions();
  const describe = useDescribe(now);
  const [announcement, setAnnouncement] = useState('');
  const [error, setError] = useState<string | null>(null);
  const report = <T,>(
    edit: Promise<Result<T, FollowUpError>>,
    said: (data: T) => string,
    leaves = false,
  ) => {
    void edit.then((result) => {
      setError(result.success ? null : t(result.error.messageKey));
      setAnnouncement(result.success ? said(result.data) : '');
      if (result.success && leaves) {
        heading.current?.focus();
      }
    });
  };
  const fireTime = (followUp: FollowUp) => Date.parse(followUp.nextFireAt ?? followUp.dueAt);
  return {
    announcement,
    error,
    done: () => {
      report(actions.complete(repoId), () => t('followUps.announce.done'), true);
    },
    remove: () => {
      report(actions.remove(repoId), () => t('followUps.announce.removed'), true);
    },
    snooze: (until: number) => {
      report(actions.snooze(repoId, until), (followUp) =>
        t('followUps.announce.snoozed', { when: describe(fireTime(followUp)).text }),
      );
    },
    announceSet: (followUp: FollowUp) => {
      setError(null);
      setAnnouncement(t('followUps.announce.set', { when: describe(fireTime(followUp)).text }));
    },
  };
}

function OpenFollowUp(props: {
  readonly fireAt: number;
  readonly reason: string | null;
  readonly now: number;
  readonly onDone: () => void;
}): ReactElement {
  const { t } = useT();
  const { state, text } = useDescribe(props.now)(props.fireAt);
  return (
    <div className="flex flex-wrap items-stretch border-2 border-frame">
      <div
        {...dueStateAttributes(state)}
        className={`flex flex-[1_1_180px] flex-col gap-0.5 px-3.5 py-2.5 ${BLOCK_TONES[state]}`}
      >
        <span className="font-display text-[20px] leading-tight">{text}</span>
        {props.reason === null ? null : (
          <span dir="auto" className="text-sm">
            {props.reason}
          </span>
        )}
      </div>
      <button
        type="button"
        onClick={props.onDone}
        className="inline-flex min-h-11 flex-none cursor-pointer items-center justify-center gap-1.5 border-s-2 border-frame bg-bg px-4 font-bold text-ink"
      >
        <CheckIcon className="size-4" />
        <span>{t('followUps.done')}</span>
      </button>
    </div>
  );
}

/** The open follow-up with Done, Snooze and Remove, and the line before the picker. */
function OpenActions(props: {
  readonly fireAt: number;
  readonly reason: string | null;
  readonly now: number;
  readonly section: ReturnType<typeof useSectionActions>;
}): ReactElement {
  const { t } = useT();
  const { fireAt, now, section } = props;
  return (
    <>
      <OpenFollowUp fireAt={fireAt} reason={props.reason} now={now} onDone={section.done} />
      <div className="flex flex-wrap items-start gap-2">
        <SnoozeMenu now={now} fireAt={fireAt} onSnooze={section.snooze} />
        <button type="button" onClick={section.remove} className={`${PICK_BUTTON} px-4`}>
          {t('followUps.remove')}
        </button>
      </div>
      <p className="font-bold">{t('followUps.section.change')}</p>
    </>
  );
}

export function RepoFollowUpSection({ repo, now }: RepoFollowUpSectionProps): ReactElement {
  const { t } = useT();
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const section = useSectionActions(repo.id, now, heading);
  const { followUp, followUpAt } = repo;
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2.5">
      <h3
        ref={heading}
        id={headingId}
        tabIndex={-1}
        className="font-display text-[19px] font-normal"
      >
        {t('followUps.section.title')}
      </h3>
      {followUp === null || followUpAt === null ? (
        <p className="text-sm text-ink2">{t('followUps.section.none')}</p>
      ) : (
        <OpenActions fireAt={followUpAt} reason={followUp.reason} now={now} section={section} />
      )}
      <FollowUpPicker
        repoId={repo.id}
        now={now}
        reason={followUp?.reason ?? null}
        onSet={section.announceSet}
      />
      <ReminderNotice focusAfterGrant={heading} />
      {section.error === null ? null : (
        <p role="alert" className="text-[13.5px] font-bold text-danger">
          {section.error}
        </p>
      )}
      <p role="status" className="sr-only">
        {section.announcement}
      </p>
    </section>
  );
}
