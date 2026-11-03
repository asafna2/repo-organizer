// T5.07, FR-08: snoozing a follow-up, in the details pane and in the follow-up view. "Snooze"
// opens the quick picks under it (a disclosure, with aria-expanded); picking one moves the
// follow-up there, always into the future, and closes them. Escape closes them too.
import { useId, useRef, useState, type ReactElement } from 'react';
import { useT } from '@/shared/i18n/use-t';
import { quickPickAt } from './due-calc';
import { useFollowUpServices } from './follow-up-services';
import { PICK_BUTTON, QuickPicks } from './FollowUpPicker';

export interface SnoozeMenuProps {
  readonly now: number;
  /** Called with the new fire time, in epoch milliseconds. */
  readonly onSnooze: (until: number) => void;
}

export function SnoozeMenu({ now, onSnooze }: SnoozeMenuProps): ReactElement {
  const { t } = useT();
  const id = useId();
  const { timeZone } = useFollowUpServices();
  const [open, setOpen] = useState(false);
  // The picked button goes away with the menu, so the focus goes back to "Snooze".
  const toggle = useRef<HTMLButtonElement>(null);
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
        {t('followUps.snooze')}
      </button>
      <div id={id} hidden={!open}>
        {open ? (
          <QuickPicks
            label={t('followUps.snooze.label')}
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
