// T5.07, PRD 3.6 (Main.dc.html, "Follow-up"): the follow-up view at #/due, where a click on a
// reminder leads. The open follow-ups in four groups by their fire time (due-calc.ts: overdue,
// today, the next 7 days, later), soonest first, each with its date, its reason, Snooze and Done.
// A follow-up of a repository missing from the library (an import from another account) still
// shows, by its id, so its badge can always be cleared. The name of a repository opens its
// details. Every edit refreshes the reminders, is announced with the repository's name in a
// status region that stays on the page, and moves the focus to the view's heading, since the item
// leaves its place once the change is read back.
import { useId, useMemo, useRef, useState, type ReactElement, type RefObject } from 'react';
import { ownerPrefix } from '@/features/dashboard-ui/repo-parts';
import type { RepoView } from '@/features/search/repo-view';
import type { FollowUp } from '@/shared/db/types';
import type { MessageKey } from '@/shared/i18n/en';
import { useT } from '@/shared/i18n/use-t';
import { CheckIcon } from '@/shared/ui/icons';
import { DUE_GROUPS, dueWindow, groupByDue, type DueGroup } from './due-calc';
import { DueBadge } from './DueChip';
import { DueHead } from './DueHead';
import { describeDue } from './due-label';
import { useFollowUpActions } from './follow-up-actions';
import { useFollowUpServices } from './follow-up-services';
import { PICK_BUTTON } from './FollowUpPicker';
import { SnoozeMenu } from './SnoozeMenu';

export interface DueViewProps {
  /** Every repository as a view, or null while loading. */
  readonly views: readonly RepoView[] | null;
  /** Every open follow-up, by repository (a repository may be missing from the views). */
  readonly followUps: ReadonlyMap<number, FollowUp>;
  readonly now: number;
  readonly openId: number | null;
  readonly onOpen: (id: number) => void;
  /** The user data could not be read, so the follow-ups are unknown. */
  readonly userDataFailed?: boolean;
}

interface DueItem {
  readonly repoId: number;
  readonly view: RepoView | null;
  readonly followUp: FollowUp;
  readonly fireAt: number;
}

const GROUP_TITLES: Readonly<Record<DueGroup, MessageKey>> = {
  overdue: 'due.group.overdue',
  today: 'due.group.today',
  week: 'due.group.week',
  later: 'due.group.later',
};

function dueItems(views: readonly RepoView[], followUps: ReadonlyMap<number, FollowUp>) {
  const byId = new Map(views.map((view) => [view.id, view]));
  return [...followUps.values()].flatMap((followUp): readonly DueItem[] =>
    followUp.nextFireAt === null
      ? []
      : [
          {
            repoId: followUp.repoId,
            view: byId.get(followUp.repoId) ?? null,
            followUp,
            fireAt: Date.parse(followUp.nextFireAt),
          },
        ],
  );
}

interface ItemActions {
  readonly snooze: (item: DueItem, until: number) => void;
  readonly done: (item: DueItem) => void;
}

/** The edits of the view, announced by the repository's name, the focus on the heading. */
function useDueActions(now: number, heading: RefObject<HTMLHeadingElement | null>) {
  const { t, locale } = useT();
  const actions = useFollowUpActions();
  const { timeZone } = useFollowUpServices();
  const [announcement, setAnnouncement] = useState('');
  const [error, setError] = useState<string | null>(null);
  const nameOf = (item: DueItem) =>
    item.view?.fullName ?? t('followUps.notification.unknownRepo', { id: String(item.repoId) });
  const settle = (ok: boolean, text: string, messageKey: MessageKey | null): void => {
    setAnnouncement(ok ? text : '');
    setError(messageKey === null ? null : t(messageKey));
    if (ok) {
      heading.current?.focus();
    }
  };
  const handlers: ItemActions = {
    snooze: (item, until) => {
      void actions.snooze(item.repoId, until).then((result) => {
        const { text: when } = describeDue(until, { now, timeZone, t, locale });
        const said = t('due.announce.snoozed', { name: nameOf(item), when });
        settle(result.success, said, result.success ? null : result.error.messageKey);
      });
    },
    done: (item) => {
      void actions.complete(item.repoId).then((result) => {
        const said = t('due.announce.done', { name: nameOf(item) });
        settle(result.success, said, result.success ? null : result.error.messageKey);
      });
    },
  };
  return { announcement, error, handlers, nameOf };
}

/** The repository's name; its `id` describes the row's actions (review L5). */
function ItemName(
  props: { readonly item: DueItem; readonly label: string; readonly id: string } & OpenProps,
) {
  const { item } = props;
  if (item.view === null) {
    return (
      <bdi id={props.id} dir="auto" className="font-mono text-[15px] font-bold">
        {props.label}
      </bdi>
    );
  }
  return (
    <button
      type="button"
      aria-current={props.openId === item.repoId ? 'true' : undefined}
      onClick={() => {
        props.onOpen(item.repoId);
      }}
      className="cursor-pointer self-start text-start underline-offset-3 hover:underline"
    >
      <bdi id={props.id} dir="ltr" className="font-mono text-[15px]">
        <span className="text-ink2">{ownerPrefix(item.view)}</span>
        <span className="font-bold">{item.view.name}</span>
      </bdi>
    </button>
  );
}

interface OpenProps {
  readonly openId: number | null;
  readonly onOpen: (id: number) => void;
}

function DueRow(
  props: {
    readonly item: DueItem;
    readonly now: number;
    readonly label: string;
    readonly actions: ItemActions;
  } & OpenProps,
): ReactElement {
  const { t } = useT();
  const nameId = useId();
  const { item, now, actions } = props;
  return (
    <li className="flex flex-wrap items-start gap-x-4 gap-y-2 border-[1.5px] border-frame bg-card px-4 py-3">
      <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-1">
        <ItemName {...props} id={nameId} />
        {item.followUp.reason === null ? null : (
          <p dir="auto" className="text-sm text-ink2">
            {item.followUp.reason}
          </p>
        )}
      </div>
      <DueBadge fireAt={item.fireAt} now={now} />
      <div className="flex flex-wrap items-start gap-2">
        <SnoozeMenu
          now={now}
          fireAt={item.fireAt}
          describedBy={nameId}
          onSnooze={(until) => {
            actions.snooze(item, until);
          }}
        />
        <button
          type="button"
          aria-describedby={nameId}
          onClick={() => {
            actions.done(item);
          }}
          className={`${PICK_BUTTON} inline-flex items-center gap-1.5 px-4 font-bold`}
        >
          <CheckIcon className="size-4" />
          <span>{t('followUps.done')}</span>
        </button>
      </div>
    </li>
  );
}

function GroupSection(
  props: {
    readonly group: DueGroup;
    readonly items: readonly DueItem[];
    readonly now: number;
    readonly nameOf: (item: DueItem) => string;
    readonly actions: ItemActions;
  } & OpenProps,
): ReactElement {
  const { t } = useT();
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-2.5">
      <h2 className="flex items-baseline gap-2 font-display text-[24px] font-normal">
        <span id={titleId}>{t(GROUP_TITLES[props.group])}</span>
        <span aria-hidden="true" className="font-mono text-[15px] font-bold">
          {props.items.length}
        </span>
      </h2>
      <ul className="flex flex-col gap-2">
        {props.items.map((item) => (
          <DueRow key={item.repoId} {...props} item={item} label={props.nameOf(item)} />
        ))}
      </ul>
    </section>
  );
}

export function DueView(props: DueViewProps): ReactElement {
  const { views, followUps, now } = props;
  const { t } = useT();
  const { timeZone } = useFollowUpServices();
  const heading = useRef<HTMLHeadingElement>(null);
  const { announcement, error, handlers, nameOf } = useDueActions(now, heading);
  const items = useMemo(
    () => (views === null ? [] : dueItems(views, followUps)),
    [views, followUps],
  );
  const groups = useMemo(
    () => groupByDue(items, (item) => item.fireAt, dueWindow(now, timeZone)),
    [items, now, timeZone],
  );
  const open = { openId: props.openId, onOpen: props.onOpen };
  return (
    <section className="flex min-w-0 flex-[999_1_520px] flex-col gap-[22px] px-[clamp(16px,3vw,32px)] pt-7 pb-12">
      <DueHead heading={heading} count={items.length} />
      {views === null ? (
        <DueWaiting failed={props.userDataFailed === true} />
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center gap-3 border-2 border-dashed border-frame px-5 py-14 text-center">
          <p className="font-display text-[26px]">{t('due.empty.title')}</p>
          <p className="text-ink2">{t('due.empty.body')}</p>
        </div>
      ) : (
        DUE_GROUPS.map((group) =>
          groups[group].length === 0 ? null : (
            <GroupSection
              key={group}
              {...{ group, now, nameOf, ...open }}
              items={groups[group]}
              actions={handlers}
            />
          ),
        )
      )}
      {error === null ? null : (
        <p role="alert" className="font-bold text-danger">
          {error}
        </p>
      )}
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </section>
  );
}

function DueWaiting({ failed }: { readonly failed: boolean }): ReactElement {
  const { t } = useT();
  return failed ? (
    <p role="alert" className="border-2 border-frame p-4 font-bold text-danger">
      {t('errors.userData.read')}
    </p>
  ) : (
    <p className="text-ink2">{t('empty.loading')}</p>
  );
}
