// D64 (S01, S5): the repository whose follow-up is late or due today, first in the grid at
// double width (due-lead.ts): the due cover under a wash, the owner and the name over it, and a
// panel of smoked glass (round 24) with the follow-up in today's words ("Follow-up: today,
// 14:00"), its reason, the language and when it joined, and three actions: "Open on GitHub", the
// change or snooze menu (today's rule: "Change" while it is not due yet, "Snooze" once it is,
// offering only the quick picks later than it) and "Done". The actions follow the card's button
// (RepoGrid.tsx draws a wide card's button first), which opens the details, and take the tab
// order with it, as the quick actions do; they are described by the repository's name. Each says
// what it did with that name through `onSay`, as the due list does, since "Done" and every pick
// (all of them tomorrow or later) take the card from the first place: `onLeave` tells the grid
// as the action is pressed, so the focus can go to the card in its place.
// Only a late follow-up is drawn in the accent; one due today stays neutral (round 19).
import { useId, type ReactElement, type ReactNode, type Ref } from 'react';
import type { CardState } from '@/features/dashboard-ui/grid-props';
import { dateLine } from '@/features/dashboard-ui/repo-parts';
import type { QuickPick } from '@/features/follow-ups/due-calc';
import { describeDue } from '@/features/follow-ups/due-label';
import { useFollowUpActions } from '@/features/follow-ups/follow-up-actions';
import { useFollowUpServices } from '@/features/follow-ups/follow-up-services';
import { PICK_LABELS } from '@/features/follow-ups/FollowUpPicker';
import { useLaterPicks } from '@/features/follow-ups/SnoozeMenu';
import type { RepoView } from '@/features/search/repo-view';
import { useT } from '@/shared/i18n/use-t';
import { Cover } from '../covers/Cover';
import { Icon } from './icons';
import { CardChips } from './PosterCard';
import { languageColor, textDirection } from './poster-text';
import { useMenu } from './use-menu';

/** What the card says once an action is written, or why it was not. */
export type DueSay = (text: string, failed: boolean) => void;

export interface DueCardProps {
  readonly repo: RepoView;
  readonly state: CardState;
  readonly onSay: DueSay;
  /**
   * Called with the repository's id as "Done" or a pick is pressed, since the card is about to
   * leave the first place, and with null when the write fails and it stays.
   */
  readonly onLeave: (id: number | null) => void;
}

/** The design fits the name to the card (parts.mjs fit(name, 560, 44)): 44px down to 26px. */
export function dueNameSize(name: string): number {
  return Math.max(26, Math.min(44, Math.floor(560 / (name.length * 0.57))));
}

function useDueActions(props: DueCardProps) {
  const { repo, state, onSay, onLeave } = props;
  const { t, locale } = useT();
  const { timeZone } = useFollowUpServices();
  const actions = useFollowUpActions();
  const name = repo.fullName;
  const settle = (failed: boolean, text: string): void => {
    if (failed) {
      onLeave(null);
    }
    onSay(text, failed);
  };
  const done = (): void => {
    onLeave(repo.id);
    void actions.complete(repo.id).then((result) => {
      if (result.success) {
        settle(false, t('due.announce.done', { name }));
      } else {
        settle(true, t(result.error.messageKey));
      }
    });
  };
  const snooze = (until: number): void => {
    onLeave(repo.id);
    void actions.snooze(repo.id, until).then((result) => {
      const when = describeDue(until, { now: state.now, timeZone, t, locale }).text;
      if (result.success) {
        settle(false, t('due.announce.snoozed', { name, when }));
      } else {
        settle(true, t(result.error.messageKey));
      }
    });
  };
  return { done, snooze };
}

/** The later quick picks, the items of the menu over the trigger. */
function PickItems(props: {
  readonly picks: readonly QuickPick[];
  readonly onPick: (pick: QuickPick) => void;
}): ReactNode {
  const { t } = useT();
  return props.picks.map((pick) => (
    <button
      key={pick}
      type="button"
      role="menuitem"
      tabIndex={-1}
      onClick={() => {
        props.onPick(pick);
      }}
      className="rn-menu-item"
    >
      {t(PICK_LABELS[pick])}
    </button>
  ));
}

/** The trigger of the menu: a calendar, its word and a chevron (round 21). */
function SnoozeTrigger(props: {
  readonly ref: Ref<HTMLButtonElement>;
  readonly tabIndex: number;
  readonly open: boolean;
  readonly menuId: string;
  readonly describedBy: string;
  readonly label: string;
  readonly onToggle: () => void;
}): ReactElement {
  const { ref, open, menuId } = props;
  return (
    <button
      ref={ref}
      type="button"
      tabIndex={props.tabIndex}
      aria-haspopup="menu"
      aria-expanded={open}
      aria-controls={open ? menuId : undefined}
      aria-describedby={props.describedBy}
      onClick={props.onToggle}
      className="rn-button rn-due-glass"
    >
      <Icon name="calendar" size={17} />
      <span>{props.label}</span>
      <Icon name="chevron" size={14} />
    </button>
  );
}

/** "Change" or "Snooze": a menu of the quick picks later than the follow-up (SnoozeMenu's rule). */
function DueSnooze(props: {
  readonly now: number;
  readonly fireAt: number;
  readonly tabIndex: number;
  readonly describedBy: string;
  readonly onSnooze: (until: number) => void;
}): ReactElement | null {
  const { now, fireAt } = props;
  const { t } = useT();
  const menuId = useId();
  const { picks, at } = useLaterPicks(now, fireAt);
  const { open, setOpen, done, button, menu, onKeyDown } = useMenu();
  if (picks.length === 0) {
    return null;
  }
  const due = fireAt <= now;
  return (
    <div className="rn-due-snooze">
      <SnoozeTrigger
        ref={button}
        {...{ open, menuId, describedBy: props.describedBy, tabIndex: props.tabIndex }}
        label={t(due ? 'followUps.snooze' : 'followUps.change')}
        onToggle={() => {
          setOpen((was) => !was);
        }}
      />
      {open ? (
        <div
          ref={menu}
          id={menuId}
          role="menu"
          aria-label={t(due ? 'followUps.snooze.label' : 'followUps.change.label')}
          className="rn-menu rn-due-menu"
          onKeyDown={onKeyDown}
        >
          <PickItems
            picks={picks}
            onPick={(pick) => {
              done();
              props.onSnooze(at(pick));
            }}
          />
        </div>
      ) : null}
    </div>
  );
}

function DueTitle({ repo, nameId }: { readonly repo: RepoView; readonly nameId: string }) {
  const owner = repo.ownerLogin;
  return (
    <div className="rn-due-title" lang="en">
      <span className="rn-due-owner">
        <span className="rn-due-avatar" aria-hidden="true">
          {owner.slice(0, 1).toUpperCase()}
        </span>
        <bdi className="rn-truncate" dir="ltr">
          {owner}
        </bdi>
      </span>
      <span
        id={nameId}
        className="rn-due-name"
        dir="ltr"
        style={{ fontSize: dueNameSize(repo.name) }}
      >
        {repo.name}
      </span>
    </div>
  );
}

/** The panel's facts: the follow-up, its reason, the language and when it joined. */
function DueFacts({ repo, now }: { readonly repo: RepoView; readonly now: number }): ReactNode {
  const { t, locale } = useT();
  const { timeZone } = useFollowUpServices();
  const { state, text } = describeDue(repo.followUpAt ?? now, { now, timeZone, t, locale });
  const reason = repo.followUp?.reason ?? null;
  return (
    <>
      <p className="rn-due-row">
        <span className={state === 'overdue' ? 'rn-due-pill rn-due-late' : 'rn-due-pill'}>
          <Icon name="clock" size={15} />
          {t('followUps.chip', { when: text })}
        </span>
      </p>
      {reason === null ? null : (
        <p className="rn-due-why" dir={textDirection(reason)}>
          {reason}
        </p>
      )}
      <p className="rn-due-meta">
        {repo.language === null ? null : (
          <span className="rn-lang">
            <span className="rn-lang-ring" style={{ color: languageColor(repo.language) }} />
            <bdi>{repo.language}</bdi>
          </span>
        )}
        <span className="rn-truncate">{dateLine(repo, now, t, locale)}</span>
      </p>
    </>
  );
}

function DueActs(props: DueCardProps & { readonly nameId: string }): ReactElement {
  const { repo, state, nameId } = props;
  const { t } = useT();
  const { done, snooze } = useDueActions(props);
  // The quick actions' rule: in the tab order only with the card's button, which they put there.
  const tabIndex = state.tabbable ? 0 : -1;
  return (
    <div className="rn-due-acts" onFocus={state.focusItem}>
      <a
        href={repo.htmlUrl}
        target="_blank"
        rel="noopener noreferrer"
        tabIndex={tabIndex}
        aria-describedby={nameId}
        className="rn-button rn-due-open"
      >
        <Icon name="external" size={17} />
        <span>{t('details.openGitHub')}</span>
        <span className="sr-only">{t('common.newTab')}</span>
      </a>
      <DueSnooze
        now={state.now}
        fireAt={repo.followUpAt ?? state.now}
        tabIndex={tabIndex}
        describedBy={nameId}
        onSnooze={snooze}
      />
      <button
        type="button"
        tabIndex={tabIndex}
        aria-describedby={nameId}
        onClick={done}
        className="rn-button rn-due-glass"
      >
        <Icon name="check" size={17} />
        <span>{t('followUps.done')}</span>
      </button>
    </div>
  );
}

export function DueCard(props: DueCardProps): ReactElement {
  const { repo, state } = props;
  const nameId = useId();
  const classes = [
    'rn-card rn-due',
    state.current ? 'rn-card-current' : '',
    state.selected ? 'rn-card-selected' : '',
  ];
  return (
    <article className={classes.join(' ').trim()}>
      <div className="rn-card-cover rn-due-cover">
        <Cover fullName={repo.fullName} variant="due" />
      </div>
      <CardChips repo={repo} lead={state.lead} folder={false} />
      <DueTitle repo={repo} nameId={nameId} />
      <div className="rn-due-panel">
        <DueFacts repo={repo} now={state.now} />
        <DueActs {...props} nameId={nameId} />
      </div>
    </article>
  );
}
