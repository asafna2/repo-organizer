// T5.07, FR-08: snoozing a follow-up, in the details pane and in the follow-up view. "Snooze"
// opens the quick picks under it (a disclosure, with aria-expanded); picking one moves the
// follow-up there and closes them. Escape closes them too. A snooze never moves a follow-up
// earlier (review L3): only the quick picks later than its fire time are offered, one that is not
// due yet is changed rather than snoozed, and the action says so; with no later pick there is no
// menu (the picker of the details still takes any date). In a list, the action is described by
// what it is about, such as the row's repository (review L5).
import { useId, useRef, useState, type KeyboardEvent, type ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { QUICK_PICKS, quickPickAt, type QuickPick } from './due-calc';
import { useFollowUpServices } from './follow-up-services';
import { PICK_BUTTON, QuickPicks } from './FollowUpPicker';

export interface SnoozeMenuProps {
  readonly now: number;
  /** The follow-up's current fire time, in epoch milliseconds. */
  readonly fireAt: number;
  /** Called with the new fire time, in epoch milliseconds. */
  readonly onSnooze: (until: number) => void;
  /** The id of what the action is about, such as the repository of a row (review L5). */
  readonly describedBy?: string;
}

/** The quick picks later than `fireAt`, in their usual order, and the instant of a pick. */
export function useLaterPicks(now: number, fireAt: number) {
  const { timeZone } = useFollowUpServices();
  const at = (pick: QuickPick) => quickPickAt(pick, now, timeZone);
  const picks: readonly QuickPick[] = QUICK_PICKS.filter((pick) => at(pick) > fireAt);
  return { picks, at };
}

/** An open state that Escape ends; after a pick the focus goes back to the toggle. */
function useDisclosure() {
  const [open, setOpen] = useState(false);
  // The picked button goes away with the menu, so the focus goes back to the toggle.
  const toggleRef = useRef<HTMLButtonElement>(null);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape' && open) {
      event.stopPropagation();
      setOpen(false);
    }
  };
  const close = () => {
    setOpen(false);
    toggleRef.current?.focus();
  };
  return { open, setOpen, toggleRef, onKeyDown, close };
}

export function SnoozeMenu(props: SnoozeMenuProps): ReactElement | null {
  const { now, fireAt } = props;
  const { t } = useT();
  const id = useId();
  const { picks, at } = useLaterPicks(now, fireAt);
  const { open, setOpen, toggleRef, onKeyDown, close } = useDisclosure();
  if (picks.length === 0) {
    return null;
  }
  const due = fireAt <= now;
  return (
    <div className="flex flex-col gap-2" onKeyDown={onKeyDown}>
      <button
        ref={toggleRef}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-describedby={props.describedBy}
        onClick={() => {
          setOpen(!open);
        }}
        className={`${PICK_BUTTON} self-start px-4 font-bold`}
      >
        {t(due ? 'followUps.snooze' : 'followUps.change')}
      </button>
      <div id={id} hidden={!open}>
        {open ? (
          <QuickPicks
            label={t(due ? 'followUps.snooze.label' : 'followUps.change.label')}
            picks={picks}
            onPick={(pick) => {
              close();
              props.onSnooze(at(pick));
            }}
          />
        ) : null}
      </div>
    </div>
  );
}
