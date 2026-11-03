// T5.07, FR-08: snoozing a follow-up, in the details pane and in the follow-up view. "Snooze"
// opens the quick picks under it (a disclosure, with aria-expanded); picking one moves the
// follow-up there and closes them. Escape closes them too. A snooze never moves a follow-up
// earlier (review L3): only the quick picks later than its fire time are offered, one that is not
// due yet is changed rather than snoozed, and the action says so; with no later pick there is no
// menu (the picker of the details still takes any date).
import { useId, useRef, useState, type ReactElement } from 'react';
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
}

/** The quick picks later than `fireAt`, in their usual order. */
function useLaterPicks(now: number, fireAt: number): readonly QuickPick[] {
  const { timeZone } = useFollowUpServices();
  return QUICK_PICKS.filter((pick) => quickPickAt(pick, now, timeZone) > fireAt);
}

export function SnoozeMenu({ now, fireAt, onSnooze }: SnoozeMenuProps): ReactElement | null {
  const { t } = useT();
  const id = useId();
  const { timeZone } = useFollowUpServices();
  const picks = useLaterPicks(now, fireAt);
  const [open, setOpen] = useState(false);
  // The picked button goes away with the menu, so the focus goes back to the toggle.
  const toggle = useRef<HTMLButtonElement>(null);
  if (picks.length === 0) {
    return null;
  }
  const due = fireAt <= now;
  return (
    <div
      className="flex flex-col gap-2"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation();
          setOpen(false);
        }
      }}
    >
      <button
        ref={toggle}
        type="button"
        aria-expanded={open}
        aria-controls={id}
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
              setOpen(false);
              toggle.current?.focus();
              onSnooze(quickPickAt(pick, now, timeZone));
            }}
          />
        ) : null}
      </div>
    </div>
  );
}
